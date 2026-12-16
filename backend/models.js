import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true },
  registrationNumber: { type: String, trim: true, sparse: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: String,
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'lecturer', 'hod', 'registry', 'admin'], default: 'student' },
  school: String,
  department: String,
  programme: String,
  yearOfStudy: Number,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});
userSchema.methods.comparePassword = function (candidate) { return bcrypt.compare(candidate, this.password); };

export const User = mongoose.model('User', userSchema);

export const Department = mongoose.model('Department', new mongoose.Schema({
  departmentName: { type: String, required: true, unique: true },
  school: { type: String, required: true },
  description: String
}, { timestamps: true }));

export const CourseUnit = mongoose.model('CourseUnit', new mongoose.Schema({
  courseCode: { type: String, required: true, unique: true },
  courseTitle: { type: String, required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  assignedLecturer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  academicYear: String
}, { timestamps: true }));

const claimSchema = new mongoose.Schema({
  claimReference: { type: String, required: true, unique: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  courseUnitCode: { type: String, required: true },
  courseUnitTitle: { type: String, required: true },
  assessmentType: { type: String, required: true, enum: ['CAT 1', 'CAT 2', 'Practical Assessment', 'Final Examination', 'Complete Missing Unit Result'] },
  academicYear: { type: String, required: true },
  semester: { type: String, required: true },
  lecturer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lecturerName: String,
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
  description: { type: String, required: true },
  discoveredAt: Date,
  supportingDocuments: [{ fileName: String, fileUrl: String, fileType: String, publicId: String }],
  currentStatus: { type: String, default: 'Submitted', index: true },
  isOpen: { type: Boolean, default: true },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resolutionDate: Date,
  resolutionRemarks: String,
  timeline: [{
    previousStatus: String,
    newStatus: String,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    comments: String,
    changedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

claimSchema.index(
  { student: 1, courseUnitCode: 1, academicYear: 1, semester: 1, assessmentType: 1, isOpen: 1 },
  { unique: true, partialFilterExpression: { isOpen: true }, name: 'one_open_claim_per_unit_assessment' }
);
export const MissingMarkClaim = mongoose.model('MissingMarkClaim', claimSchema);

export const Notification = mongoose.model('Notification', new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  claim: { type: mongoose.Schema.Types.ObjectId, ref: 'MissingMarkClaim' },
  isRead: { type: Boolean, default: false }
}, { timestamps: true }));

export const AuditLog = mongoose.model('AuditLog', new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: String,
  claim: { type: mongoose.Schema.Types.ObjectId, ref: 'MissingMarkClaim' },
  previousStatus: String,
  newStatus: String,
  description: String
}, { timestamps: true }));
