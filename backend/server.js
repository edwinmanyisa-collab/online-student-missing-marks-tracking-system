import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { v2 as cloudinary } from 'cloudinary';
import { User, Department, CourseUnit, MissingMarkClaim, Notification, AuditLog } from './models.js';

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
const allowedOrigins = (process.env.CLIENT_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'))
  .split(',').map(origin => origin.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be configured with at least 32 characters');
const cloudConfigured = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']
  .every(name => Boolean(process.env[name]));
const uploadDir = path.resolve('uploads');
if (!cloudConfigured && !process.env.VERCEL) fs.mkdirSync(uploadDir, { recursive: true });
if (cloudConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

const localStorage = process.env.VERCEL
  ? multer.memoryStorage()
  : multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname)}`)
  });
const cloudStorage = {
  _handleFile(_req, file, callback) {
    const extension = path.extname(file.originalname).slice(1).toLowerCase();
    const publicId = `missing-marks-evidence/${Date.now()}-${crypto.randomUUID()}`;
    const stream = cloudinary.uploader.upload_stream({
      public_id: publicId,
      resource_type: 'raw',
      type: 'authenticated',
      format: extension,
      overwrite: false
    }, (error, result) => {
      if (error || !result) return callback(error || new Error('Evidence upload did not return a file'));
      callback(null, {
        path: result.secure_url,
        filename: result.public_id,
        publicId: result.public_id,
        size: result.bytes
      });
    });
    file.stream.on('error', callback);
    file.stream.pipe(stream);
  },
  _removeFile(_req, file, callback) {
    cloudinary.uploader.destroy(file.filename, { resource_type: 'raw', type: 'authenticated' })
      .then(() => callback(null), callback);
  }
};
const evidenceStorage = cloudConfigured ? cloudStorage : localStorage;
const upload = multer({
  storage: evidenceStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const validTypes = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
    if (validTypes[extension] === file.mimetype) return cb(null, true);
    cb(Object.assign(new Error('Only PDF, JPG, and PNG files are allowed'), { status: 400 }));
  }
});

let databaseConnection;
async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGODB_URI) throw Object.assign(new Error('Database is not configured'), { status: 503 });
  if (!databaseConnection) {
    databaseConnection = mongoose.connect(process.env.MONGODB_URI).catch(error => {
      databaseConnection = null;
      throw error;
    });
  }
  await databaseConnection;
}
app.use('/api', async (_req, res, next) => {
  try {
    if (process.env.VERCEL && !cloudConfigured && _req.path === '/claims' && _req.method === 'POST') {
      throw Object.assign(new Error('Evidence uploads require Cloudinary to be configured in production'), { status: 503 });
    }
    await connectDatabase();
    next();
  } catch (error) { next(error); }
});

function sign(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, jwtSecret, { expiresIn: '8h' });
}
async function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session' });
  }
  req.user = await User.findById(payload.sub);
  if (!req.user || !req.user.isActive) return res.status(401).json({ message: 'Account is unavailable' });
  next();
}
function allow(...roles) {
  return (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'You do not have permission for this action' });
}

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { fullName, registrationNumber, email, phone, school, department, programme, yearOfStudy, password } = req.body;
    if (!fullName?.trim() || !registrationNumber?.trim() || !email?.trim() || !school?.trim() || !department?.trim() || !programme?.trim() || !password) throw Object.assign(new Error('Please complete all required fields'), { status: 400 });
    if (password.length < 8) throw Object.assign(new Error('Password must contain at least 8 characters'), { status: 400 });
    if (await User.exists({ email: email.toLowerCase() })) throw Object.assign(new Error('An account already exists with this email'), { status: 409 });
    const dep = await Department.findOne({ departmentName: department.trim(), school: school.trim() });
    if (!dep) throw Object.assign(new Error('The selected department was not found. Contact your department administrator.'), { status: 400 });
    const user = await User.create({ fullName, registrationNumber, email, phone, school, department: dep.departmentName, programme, yearOfStudy, password, role: 'student' });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (error) { next(error); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email?.toLowerCase() }).select('+password');
    if (!user || !(await user.comparePassword(password))) throw Object.assign(new Error('Incorrect email or password'), { status: 401 });
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (error) { next(error); }
});
app.post('/api/auth/logout', auth, (_req, res) => res.json({ message: 'Logged out' }));
app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

function publicUser(user) {
  return { id: user._id, fullName: user.fullName, registrationNumber: user.registrationNumber, email: user.email, phone: user.phone, role: user.role, school: user.school, department: user.department, programme: user.programme, yearOfStudy: user.yearOfStudy };
}

app.get('/api/users', auth, allow('admin'), async (_req, res) => {
  res.json(await User.find().sort({ createdAt: -1 }));
});
app.get('/api/users/:id', auth, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) throw Object.assign(new Error('Permission denied'), { status: 403 });
    const user = await User.findById(req.params.id);
    if (!user) throw Object.assign(new Error('User not found'), { status: 404 });
    res.json(publicUser(user));
  } catch (error) { next(error); }
});
app.put('/api/users/:id', auth, async (req, res, next) => {
  try {
    if (req.user.role !== 'admin' && req.user.id !== req.params.id) return res.status(403).json({ message: 'Permission denied' });
    const allowed = req.user.role === 'admin'
      ? ['fullName', 'registrationNumber', 'email', 'phone', 'school', 'department', 'programme', 'yearOfStudy', 'role', 'isActive']
      : ['fullName', 'email', 'phone', 'programme', 'yearOfStudy'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)));
    res.json(await User.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }));
  } catch (error) { next(error); }
});
app.delete('/api/users/:id', auth, allow('admin'), async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!user) throw Object.assign(new Error('User not found'), { status: 404 });
    res.json({ message: 'User account deactivated' });
  } catch (error) { next(error); }
});
app.put('/api/users/:id/password', auth, async (req, res, next) => {
  try {
    if (req.user.id !== req.params.id) throw Object.assign(new Error('Permission denied'), { status: 403 });
    const user = await User.findById(req.params.id).select('+password');
    if (!user || !(await user.comparePassword(req.body.currentPassword || ''))) throw Object.assign(new Error('Current password is incorrect'), { status: 400 });
    if (typeof req.body.newPassword !== 'string' || req.body.newPassword.length < 8) throw Object.assign(new Error('New password must contain at least 8 characters'), { status: 400 });
    user.password = req.body.newPassword;
    await user.save();
    res.json({ message: 'Password updated' });
  } catch (error) { next(error); }
});

app.post('/api/claims', auth, allow('student'), upload.array('documents', 5), async (req, res, next) => {
  try {
    const { courseUnitCode, courseUnitTitle, assessmentType, academicYear, semester, lecturerName, department, description, discoveredAt } = req.body;
    if (!courseUnitCode || !courseUnitTitle || !assessmentType || !academicYear || !semester || !department || !description) throw Object.assign(new Error('Please complete all required claim fields'), { status: 400 });
    const dep = await Department.findById(department).catch(() => null) || await Department.findOne({ departmentName: department });
    if (!dep) throw Object.assign(new Error('Department not found'), { status: 400 });
    const duplicate = await MissingMarkClaim.exists({
      student: req.user._id, courseUnitCode: courseUnitCode.trim().toUpperCase(), academicYear, semester, assessmentType,
      currentStatus: { $nin: ['Resolved', 'Rejected'] }
    });
    if (duplicate) throw Object.assign(new Error('An unresolved claim for this unit, semester, and assessment already exists'), { status: 409 });
    const claimReference = `MSU-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const documents = (req.files || []).map(file => ({
      fileName: file.originalname,
      fileUrl: cloudConfigured ? file.path : `/local-evidence/${file.filename}`,
      publicId: cloudConfigured ? file.publicId : undefined,
      fileType: file.mimetype
    }));
    const claim = await MissingMarkClaim.create({
      claimReference, student: req.user._id, courseUnitCode: courseUnitCode.trim().toUpperCase(), courseUnitTitle,
      assessmentType, academicYear, semester, lecturerName, department: dep._id, description,
      discoveredAt: discoveredAt || undefined, supportingDocuments: documents,
      timeline: [{ previousStatus: null, newStatus: 'Submitted', user: req.user._id, comments: 'Claim submitted by student' }]
    });
    await Notification.create({ recipient: req.user._id, title: 'Claim submitted', message: `${claimReference} was submitted successfully.`, claim: claim._id });
    const departmentOfficers = await User.find({ role: 'hod', department: dep.departmentName, isActive: true }).select('_id');
    if (departmentOfficers.length) {
      await Notification.insertMany(departmentOfficers.map(officer => ({
        recipient: officer._id,
        title: 'New departmental claim',
        message: `${claimReference} requires lecturer assignment.`,
        claim: claim._id
      })));
    }
    res.status(201).json(claim);
  } catch (error) {
    if (error.code === 11000) return next(Object.assign(new Error('An unresolved claim for this unit, semester, and assessment already exists'), { status: 409 }));
    next(error);
  }
});

app.get('/api/claims', auth, async (req, res) => {
  let filter = {};
  if (req.user.role === 'student') filter.student = req.user._id;
  if (req.user.role === 'lecturer') filter.assignedTo = req.user._id;
  if (req.user.role === 'hod') {
    const department = await Department.findOne({ departmentName: req.user.department });
    filter.department = department?._id || null;
  }
  if (req.user.role === 'registry') filter.currentStatus = { $in: ['Forwarded to Registry', 'Resolved', 'Rejected'] };
  if (req.query.status) filter.currentStatus = req.query.status;
  const claims = await MissingMarkClaim.find(filter).populate('student', 'fullName registrationNumber email department programme').populate('department', 'departmentName').populate('assignedTo', 'fullName').sort({ createdAt: -1 });
  res.json(claims);
});
app.get('/api/claims/:id', auth, async (req, res, next) => {
  try {
    const claim = await MissingMarkClaim.findById(req.params.id).populate('student', 'fullName registrationNumber email phone department programme').populate('department', 'departmentName school').populate('assignedTo', 'fullName email').populate('timeline.user', 'fullName role');
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });
    const allowed = (req.user.role !== 'student' || claim.student._id.equals(req.user._id))
      && (req.user.role !== 'lecturer' || claim.assignedTo?._id.equals(req.user._id))
      && (req.user.role !== 'hod' || claim.department?.departmentName === req.user.department)
      && (req.user.role !== 'registry' || ['Forwarded to Registry', 'Resolved', 'Rejected'].includes(claim.currentStatus));
    if (!allowed) throw Object.assign(new Error('Access denied'), { status: 403 });
    res.json(claim);
  } catch (error) { next(error); }
});

app.patch('/api/claims/:id/status', auth, allow('lecturer', 'hod', 'registry', 'admin'), async (req, res, next) => {
  try {
    const { status, comments } = req.body;
    const roleStatuses = {
      lecturer: ['Returned for Clarification', 'Lecturer Verified'],
      hod: ['Under Departmental Review', 'Approved by Department', 'Forwarded to Registry', 'Rejected'],
      registry: ['Resolved', 'Rejected'],
      admin: ['Under Lecturer Verification', 'Returned for Clarification', 'Lecturer Verified', 'Under Departmental Review', 'Approved by Department', 'Forwarded to Registry', 'Resolved', 'Rejected']
    };
    const allowedStatuses = roleStatuses[req.user.role] || [];
    if (!allowedStatuses.includes(status)) throw Object.assign(new Error('Invalid status'), { status: 400 });
    const claim = await MissingMarkClaim.findById(req.params.id).populate('department', 'departmentName');
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });
    const permitted = req.user.role === 'admin'
      || (req.user.role === 'lecturer' && claim.assignedTo?.equals(req.user._id))
      || (req.user.role === 'hod' && claim.department.departmentName === req.user.department)
      || (req.user.role === 'registry' && claim.currentStatus === 'Forwarded to Registry');
    if (!permitted) throw Object.assign(new Error('Access denied'), { status: 403 });
    const transitions = {
      lecturer: { 'Under Lecturer Verification': ['Returned for Clarification', 'Lecturer Verified'] },
      hod: { 'Lecturer Verified': ['Under Departmental Review', 'Rejected'], 'Under Departmental Review': ['Approved by Department', 'Rejected'], 'Approved by Department': ['Forwarded to Registry'] },
      registry: { 'Forwarded to Registry': ['Resolved', 'Rejected'] }
    };
    if (req.user.role !== 'admin' && !transitions[req.user.role]?.[claim.currentStatus]?.includes(status)) {
      throw Object.assign(new Error('This status transition is not available at the current stage'), { status: 409 });
    }
    const previousStatus = claim.currentStatus;
    claim.timeline.push({ previousStatus, newStatus: status, user: req.user._id, comments: comments || '' });
    claim.currentStatus = status;
    if (status === 'Resolved') claim.resolutionDate = new Date();
    if (['Resolved', 'Rejected'].includes(status)) claim.isOpen = false;
    if (comments) claim.resolutionRemarks = comments;
    await claim.save();
    await Notification.create({ recipient: claim.student, title: 'Claim status updated', message: `${claim.claimReference} is now ${status}.`, claim: claim._id });
    await AuditLog.create({ user: req.user._id, action: 'CLAIM_STATUS_CHANGED', claim: claim._id, previousStatus, newStatus: status, description: comments || '' });
    res.json(claim);
  } catch (error) { next(error); }
});

app.post('/api/claims/:id/assign', auth, allow('hod', 'admin'), async (req, res, next) => {
  try {
    const claim = await MissingMarkClaim.findById(req.params.id).populate('department', 'departmentName');
    const lecturer = await User.findById(req.body.lecturerId);
    if (!claim || !lecturer || lecturer.role !== 'lecturer') throw Object.assign(new Error('Claim or lecturer not found'), { status: 404 });
    if (req.user.role === 'hod' && claim.department.departmentName !== req.user.department) throw Object.assign(new Error('Access denied'), { status: 403 });
    if (claim.currentStatus !== 'Submitted') throw Object.assign(new Error('Only submitted claims can be assigned'), { status: 409 });
    if (lecturer.department !== claim.department.departmentName) throw Object.assign(new Error('Lecturer must belong to this department'), { status: 400 });
    const previousStatus = claim.currentStatus;
    claim.assignedTo = lecturer._id;
    claim.lecturer = lecturer._id;
    claim.currentStatus = 'Under Lecturer Verification';
    claim.timeline.push({ previousStatus, newStatus: 'Under Lecturer Verification', user: req.user._id, comments: `Assigned to ${lecturer.fullName}` });
    await claim.save();
    await Notification.create({ recipient: lecturer._id, title: 'New claim assigned', message: `${claim.claimReference} requires your verification.`, claim: claim._id });
    await AuditLog.create({ user: req.user._id, action: 'CLAIM_ASSIGNED', claim: claim._id, previousStatus, newStatus: claim.currentStatus, description: `Assigned to ${lecturer.fullName}` });
    res.json(claim);
  } catch (error) { next(error); }
});

app.post('/api/claims/:id/comments', auth, allow('lecturer', 'hod', 'registry', 'admin'), async (req, res, next) => {
  try {
    if (typeof req.body.comments !== 'string' || !req.body.comments.trim()) throw Object.assign(new Error('Comment is required'), { status: 400 });
    const claim = await MissingMarkClaim.findById(req.params.id).populate('department', 'departmentName');
    if (!claim) throw Object.assign(new Error('Claim not found'), { status: 404 });
    const permitted = req.user.role === 'admin'
      || (req.user.role === 'lecturer' && claim.assignedTo?.equals(req.user._id))
      || (req.user.role === 'hod' && claim.department.departmentName === req.user.department)
      || (req.user.role === 'registry' && ['Forwarded to Registry', 'Resolved', 'Rejected'].includes(claim.currentStatus));
    if (!permitted) throw Object.assign(new Error('Access denied'), { status: 403 });
    claim.timeline.push({ previousStatus: claim.currentStatus, newStatus: claim.currentStatus, user: req.user._id, comments: req.body.comments.trim() });
    await claim.save();
    res.json(claim);
  } catch (error) { next(error); }
});

app.get('/api/evidence/:id', auth, async (req, res, next) => {
  try {
    const claim = await MissingMarkClaim.findOne({ 'supportingDocuments._id': req.params.id })
      .populate('student', 'department').populate('department', 'departmentName');
    if (!claim) throw Object.assign(new Error('Evidence not found'), { status: 404 });
    const permitted = req.user.role === 'admin'
      || (req.user.role === 'student' && claim.student._id.equals(req.user._id))
      || (req.user.role === 'lecturer' && claim.assignedTo?.equals(req.user._id))
      || (req.user.role === 'hod' && claim.department.departmentName === req.user.department)
      || (req.user.role === 'registry' && ['Forwarded to Registry', 'Resolved', 'Rejected'].includes(claim.currentStatus));
    if (!permitted) throw Object.assign(new Error('Access denied'), { status: 403 });
    const evidence = claim.supportingDocuments.id(req.params.id);
    if (evidence.publicId && cloudConfigured) {
      const signedUrl = cloudinary.utils.private_download_url(evidence.publicId, path.extname(evidence.fileName).slice(1), {
        resource_type: 'raw',
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + 60
      });
      return res.redirect(signedUrl);
    }
    const localName = path.basename(evidence.fileUrl);
    res.sendFile(path.join(uploadDir, localName), error => { if (error && !res.headersSent) next(error); });
  } catch (error) { next(error); }
});

app.get('/api/notifications', auth, async (req, res) => res.json(await Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(50)));
app.patch('/api/notifications/:id/read', auth, async (req, res) => res.json(await Notification.findOneAndUpdate({ _id: req.params.id, recipient: req.user._id }, { isRead: true }, { new: true })));

app.get('/api/reports/overview', auth, allow('hod', 'registry', 'admin'), async (req, res) => {
  const department = req.user.role === 'hod' ? await Department.findOne({ departmentName: req.user.department }) : null;
  const baseFilter = department ? { department: department._id } : {};
  const [total, resolved, rejected, pending, byDepartment, byAssessment, resolutionStats, byTerm, awaitingAction] = await Promise.all([
    MissingMarkClaim.countDocuments(baseFilter),
    MissingMarkClaim.countDocuments({ ...baseFilter, currentStatus: 'Resolved' }),
    MissingMarkClaim.countDocuments({ ...baseFilter, currentStatus: 'Rejected' }),
    MissingMarkClaim.countDocuments({ ...baseFilter, currentStatus: { $nin: ['Resolved', 'Rejected'] } }),
    MissingMarkClaim.aggregate([{ $match: baseFilter }, { $group: { _id: '$department', count: { $sum: 1 } } }]),
    MissingMarkClaim.aggregate([{ $match: baseFilter }, { $group: { _id: '$assessmentType', count: { $sum: 1 } } }]),
    MissingMarkClaim.aggregate([
      { $match: { ...baseFilter, resolutionDate: { $ne: null } } },
      { $group: { _id: null, averageMs: { $avg: { $subtract: ['$resolutionDate', '$createdAt'] } } } }
    ]),
    MissingMarkClaim.aggregate([
      { $match: baseFilter },
      { $group: { _id: { academicYear: '$academicYear', semester: '$semester' }, count: { $sum: 1 } } },
      { $sort: { '_id.academicYear': 1, '_id.semester': 1 } }
    ]),
    MissingMarkClaim.countDocuments({
      ...baseFilter,
      currentStatus: req.user.role === 'hod' ? 'Submitted' : { $nin: ['Resolved', 'Rejected'] }
    })
  ]);
  res.json({
    total,
    resolved,
    rejected,
    pending,
    awaitingAction,
    averageResolutionTimeDays: resolutionStats[0] ? resolutionStats[0].averageMs / 86_400_000 : null,
    byDepartment,
    byAssessment,
    byTerm
  });
});
app.get('/api/reports/claims', auth, allow('hod', 'registry', 'admin'), async (req, res) => {
  const department = req.user.role === 'hod' ? await Department.findOne({ departmentName: req.user.department }) : null;
  const filter = department ? { department: department._id } : {};
  res.json(await MissingMarkClaim.find(filter).populate('student', 'fullName registrationNumber').populate('department', 'departmentName').sort({ createdAt: -1 }));
});
app.get('/api/reports/departments', auth, allow('hod', 'registry', 'admin'), async (req, res) => {
  const department = req.user.role === 'hod' ? await Department.findOne({ departmentName: req.user.department }) : null;
  const match = department ? { department: department._id } : {};
  const result = await MissingMarkClaim.aggregate([
    { $match: match },
    { $group: { _id: '$department', total: { $sum: 1 }, resolved: { $sum: { $cond: [{ $eq: ['$currentStatus', 'Resolved'] }, 1, 0] } }, pending: { $sum: { $cond: [{ $in: ['$currentStatus', ['Resolved', 'Rejected']] }, 0, 1] } } } },
    { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'department' } },
    { $unwind: '$department' },
    { $project: { _id: 0, department: '$department.departmentName', school: '$department.school', total: 1, resolved: 1, pending: 1 } },
    { $sort: { school: 1, department: 1 } }
  ]);
  res.json(result);
});

app.post('/api/admin/departments', auth, allow('admin'), async (req, res, next) => {
  try { res.status(201).json(await Department.create(req.body)); } catch (error) { next(error); }
});
app.post('/api/admin/course-units', auth, allow('admin'), async (req, res, next) => {
  try { res.status(201).json(await CourseUnit.create(req.body)); } catch (error) { next(error); }
});
app.get('/api/admin/audit-logs', auth, allow('admin'), async (_req, res) => res.json(await AuditLog.find().populate('user', 'fullName role').sort({ createdAt: -1 }).limit(100)));
app.get('/api/admin/dashboard', auth, allow('admin'), async (_req, res) => {
  const [users, students, lecturers, departments, claims] = await Promise.all([
    User.countDocuments(), User.countDocuments({ role: 'student' }), User.countDocuments({ role: 'lecturer' }),
    Department.countDocuments(), MissingMarkClaim.countDocuments()
  ]);
  res.json({ users, students, lecturers, departments, claims });
});
app.get('/api/departments', auth, async (_req, res) => res.json(await Department.find().sort({ departmentName: 1 })));
app.get('/api/department/lecturers', auth, allow('hod', 'admin'), async (req, res) => {
  const department = req.user.role === 'hod' ? req.user.department : req.query.department;
  if (!department) return res.status(400).json({ message: 'Department is required' });
  res.json(await User.find({ role: 'lecturer', department, isActive: true }).select('fullName email department').sort({ fullName: 1 }));
});
app.get('/api/public/departments', async (_req, res) => {
  res.json(await Department.find().select('departmentName school').sort({ school: 1, departmentName: 1 }));
});

app.use((error, _req, res, _next) => {
  console.error(`${error.name || 'Error'}: ${String(error.message || 'An unexpected server error occurred').replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[MongoDB URI redacted]')}`);
  const status = error.status || error.statusCode || (error instanceof multer.MulterError ? 400 : error.code === 11000 ? 409 : 500);
  res.status(status).json({ message: status >= 500 ? 'An unexpected server error occurred' : error.message });
});

const port = process.env.PORT || 5000;
async function start() {
  await connectDatabase();
  console.log('MongoDB connected');
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
}
if (!process.env.VERCEL) start().catch(error => {
  const message = String(error.message || 'Startup failed').replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[MongoDB URI redacted]');
  console.error(`${error.name || 'Error'}: ${message}`);
  process.exit(1);
});

export default app;
