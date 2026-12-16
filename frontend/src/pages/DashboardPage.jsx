import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, Bell, BookOpen, CheckCircle2, CircleHelp, ClipboardList, FilePlus2, FileText, LayoutDashboard, LogOut, Menu, Search, ShieldCheck, Users, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../services/api.js';

const statusClass = status => status.toLowerCase().replaceAll(' ', '-');
const roleNames = { student: 'Student', lecturer: 'Lecturer', hod: 'Department officer', registry: 'Registry officer', admin: 'System administrator' };

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [claims, setClaims] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [lecturers, setLecturers] = useState([]);
  const [adminStats, setAdminStats] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminLogs, setAdminLogs] = useState([]);
  const [departmentForm, setDepartmentForm] = useState({ departmentName: '', school: '' });
  const [courseForm, setCourseForm] = useState({ courseCode: '', courseTitle: '', department: '', academicYear: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [mobileNav, setMobileNav] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [claimsResult, notificationsResult] = await Promise.all([api.get('/claims'), api.get('/notifications')]);
      setClaims(claimsResult.data); setNotifications(notificationsResult.data);
      if (user.role === 'student') {
        const { data } = await api.get('/departments');
        setDepartments(data);
      }
      if (user.role === 'hod') {
        const { data } = await api.get('/department/lecturers');
        setLecturers(data);
      }
      if (user.role === 'admin') {
        const [stats, users, deps, logs] = await Promise.all([api.get('/admin/dashboard'), api.get('/users'), api.get('/departments'), api.get('/admin/audit-logs')]);
        setAdminStats(stats.data); setAdminUsers(users.data); setDepartments(deps.data); setAdminLogs(logs.data);
      }
    } catch (err) { setError(err.response?.data?.message || 'Could not load your dashboard.'); }
    finally { setLoading(false); }
  }, [user.role]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const [claimResult, notificationResult] = await Promise.all([api.get('/claims'), api.get('/notifications')]);
        setClaims(claimResult.data);
        setNotifications(notificationResult.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Live updates are temporarily unavailable.');
      }
    };
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, []);

  const filtered = useMemo(() => claims.filter(claim => `${claim.claimReference} ${claim.courseUnitCode} ${claim.courseUnitTitle} ${claim.assessmentType} ${claim.currentStatus}`.toLowerCase().includes(query.toLowerCase())), [claims, query]);
  const pending = claims.filter(c => !['Resolved', 'Rejected'].includes(c.currentStatus)).length;
  const underReview = claims.filter(c => ['Under Lecturer Verification', 'Lecturer Verified', 'Under Departmental Review', 'Forwarded to Registry'].includes(c.currentStatus)).length;
  const resolved = claims.filter(c => c.currentStatus === 'Resolved').length;
  const rejected = claims.filter(c => c.currentStatus === 'Rejected').length;

  async function signOut() { await logout(); navigate('/'); }
  async function submitClaim(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const { data } = await api.post('/claims', formData);
      setNotice(`Claim ${data.claimReference} submitted successfully.`);
      setShowForm(false); event.currentTarget.reset(); await load();
    } catch (err) { setNotice(err.response?.data?.message || 'Could not submit your claim.'); }
    window.setTimeout(() => setNotice(''), 5000);
  }
  async function changeStatus(claim, status) {
    const comments = window.prompt(`Optional note for ${status.toLowerCase()}:`);
    if (comments === null) return;
    try { await api.patch(`/claims/${claim._id}/status`, { status, comments }); await load(); }
    catch (err) { setNotice(err.response?.data?.message || 'Could not update claim.'); }
  }
  async function assignClaim(claim, lecturerId) {
    try { await api.post(`/claims/${claim._id}/assign`, { lecturerId }); await load(); }
    catch (err) { setNotice(err.response?.data?.message || 'Could not assign claim.'); }
  }
  function statusOptions(claim) {
    if (user.role === 'admin') return ['Under Lecturer Verification', 'Returned for Clarification', 'Lecturer Verified', 'Under Departmental Review', 'Approved by Department', 'Forwarded to Registry', 'Resolved', 'Rejected'];
    if (user.role === 'lecturer' && claim.currentStatus === 'Under Lecturer Verification') return ['Returned for Clarification', 'Lecturer Verified'];
    if (user.role === 'hod' && claim.currentStatus === 'Lecturer Verified') return ['Under Departmental Review', 'Rejected'];
    if (user.role === 'hod' && claim.currentStatus === 'Under Departmental Review') return ['Approved by Department', 'Rejected'];
    if (user.role === 'hod' && claim.currentStatus === 'Approved by Department') return ['Forwarded to Registry'];
    if (user.role === 'registry' && claim.currentStatus === 'Forwarded to Registry') return ['Resolved', 'Rejected'];
    return [];
  }
  function exportClaims() {
    const headers = ['Claim Reference', 'Course Unit', 'Course Title', 'Assessment', 'Academic Year', 'Semester', 'Status', 'Submitted'];
    const rows = filtered.map(c => [c.claimReference, c.courseUnitCode, c.courseUnitTitle, c.assessmentType, c.academicYear, c.semester, c.currentStatus, c.createdAt]);
    const csv = [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'missing-mark-claims.csv'; link.click();
    URL.revokeObjectURL(url);
  }
  async function markRead(notification) {
    if (notification.isRead) return;
    try {
      await api.patch(`/notifications/${notification._id}/read`);
      setNotifications(current => current.map(n => n._id === notification._id ? { ...n, isRead: true } : n));
    } catch (err) { setNotice(err.response?.data?.message || 'Could not update notification.'); }
  }
  async function openClaim(claimId) {
    try {
      const { data } = await api.get(`/claims/${claimId}`);
      setSelectedClaim(data);
    } catch (err) { setNotice(err.response?.data?.message || 'Could not open claim details.'); }
  }
  async function downloadEvidence(evidence) {
    try {
      const { data } = await api.get(`/evidence/${evidence._id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url; link.download = evidence.fileName; link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setNotice(err.response?.data?.message || 'Could not download evidence.'); }
  }
  async function createDepartment(event) {
    event.preventDefault();
    try {
      await api.post('/admin/departments', departmentForm);
      setDepartmentForm({ departmentName: '', school: '' });
      setNotice('Department created. Students can now select it during registration.');
      await load();
    } catch (err) { setNotice(err.response?.data?.message || 'Could not create department.'); }
  }
  async function createCourse(event) {
    event.preventDefault();
    try {
      await api.post('/admin/course-units', courseForm);
      setCourseForm({ courseCode: '', courseTitle: '', department: '', academicYear: '' });
      setNotice('Course unit created.');
    } catch (err) { setNotice(err.response?.data?.message || 'Could not create course unit.'); }
  }
  async function updateUserRole(id, role) {
    try {
      await api.put(`/users/${id}`, { role });
      setAdminUsers(current => current.map(account => account._id === id ? { ...account, role } : account));
      setNotice('User role updated.');
    } catch (err) { setNotice(err.response?.data?.message || 'Could not update user role.'); }
  }
  async function deactivateUser(account) {
    if (!window.confirm(`Deactivate ${account.fullName}'s account?`)) return;
    try {
      await api.delete(`/users/${account._id}`);
      setAdminUsers(current => current.map(userRecord => userRecord._id === account._id ? { ...userRecord, isActive: false } : userRecord));
      setNotice('Account deactivated.');
    } catch (err) { setNotice(err.response?.data?.message || 'Could not deactivate account.'); }
  }

  const staff = user.role !== 'student';
  return <div className="dashboard-shell">
    <aside className={`dashboard-sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <Link className="brand dashboard-brand" to="/"><span className="brand-mark"><BookOpen size={22} /></span><span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services</small></span></Link>
      <div className="sidebar-label">MAIN MENU</div>
      <button className="sidebar-link active"><LayoutDashboard size={18} /> Dashboard</button>
      {user.role === 'student' && <button className="sidebar-link" onClick={() => { setShowForm(true); setMobileNav(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><FilePlus2 size={18} /> Submit Claim</button>}
      <button className="sidebar-link" onClick={() => document.querySelector('.claims-panel')?.scrollIntoView({ behavior: 'smooth' })}><ClipboardList size={18} /> {staff ? 'Claims Inbox' : 'My Claims'}<span className="side-count">{claims.length}</span></button>
      <button className="sidebar-link" onClick={() => document.querySelector('.claims-panel')?.scrollIntoView({ behavior: 'smooth' })}><Activity size={18} /> Track Status</button>
      <button className="sidebar-link" onClick={() => document.querySelector('.bottom-widgets')?.scrollIntoView({ behavior: 'smooth' })}><Bell size={18} /> Notifications{notifications.filter(n => !n.isRead).length > 0 && <span className="notification-dot" />}</button>
      {user.role === 'admin' && <>
        <div className="sidebar-label">ADMINISTRATION</div>
        <button className="sidebar-link" onClick={() => document.querySelector('.admin-table-card')?.scrollIntoView({ behavior: 'smooth' })}><Users size={18} /> Users</button>
        <button className="sidebar-link" onClick={() => document.querySelector('.admin-forms-grid')?.scrollIntoView({ behavior: 'smooth' })}><BookOpen size={18} /> Departments</button>
        <button className="sidebar-link" onClick={() => document.querySelector('.admin-forms-grid')?.scrollIntoView({ behavior: 'smooth' })}><ClipboardList size={18} /> Course Units</button>
        <button className="sidebar-link" onClick={() => document.querySelector('.claims-panel')?.scrollIntoView({ behavior: 'smooth' })}><FileText size={18} /> Reports</button>
        <button className="sidebar-link" onClick={() => document.querySelector('.audit-list')?.scrollIntoView({ behavior: 'smooth' })}><Activity size={18} /> Audit Logs</button>
      </>}
      <div className="sidebar-bottom">
        <div className="sidebar-help"><CircleHelp size={18} /><div><strong>Need help?</strong><small>Contact your department</small></div></div>
        <button className="sidebar-logout" onClick={signOut}><LogOut size={17} /> Sign out</button>
        <button className="sidebar-link profile-link" onClick={() => document.querySelector('.sidebar-profile')?.scrollIntoView({ behavior: 'smooth' })}><Users size={18} /> My Profile</button>
        <div className="sidebar-profile"><span className="profile-avatar">{user.fullName.split(' ').map(n => n[0]).slice(0, 2).join('')}</span><span><strong>{user.fullName}</strong><small>{roleNames[user.role] || user.role}</small></span></div>
      </div>
    </aside>
    {mobileNav && <button className="sidebar-scrim" onClick={() => setMobileNav(false)} aria-label="Close menu"><X /></button>}
    <main className="dashboard-main">
      <header className="dashboard-topbar"><button className="dash-mobile-toggle" onClick={() => setMobileNav(!mobileNav)} aria-label="Open menu"><Menu size={20} /></button><div className="breadcrumb">Workspace <span>/</span> <strong>Dashboard</strong></div><div className="topbar-actions"><span className="today-label">{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date())}</span><button className="icon-button" aria-label="Notifications"><Bell size={19} />{notifications.some(n => !n.isRead) && <i />}</button><span className="topbar-avatar">{user.fullName[0]}</span><span className="topbar-user"><strong>{user.fullName}</strong><small>{roleNames[user.role] || user.role}</small></span></div></header>
      <div className="dashboard-content">
        <div className="welcome-row"><div><div className="form-eyebrow">{roleNames[user.role]?.toUpperCase()} WORKSPACE</div><h1>{user.role === 'student' ? 'Student Dashboard' : `${roleNames[user.role] || 'User'} Dashboard`}</h1><p>Welcome back, {user.fullName}{user.registrationNumber ? ` (${user.registrationNumber})` : ''}</p></div>{user.role === 'student' && <button className="button" onClick={() => setShowForm(true)}><FilePlus2 size={17} /> Submit a claim</button>}</div>
        {error && <div className="form-alert">{error} <button className="inline-button" onClick={load}>Try again</button></div>}
        {notice && <div className="notice-banner"><CheckCircle2 size={18} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
        <div className="stats-grid">
          {(user.role === 'admin' ? [
            { label: 'Registered users', value: adminStats?.users ?? 0, icon: Users, tint: 'blue' },
            { label: 'Students', value: adminStats?.students ?? 0, icon: BookOpen, tint: 'violet' },
            { label: 'Lecturers', value: adminStats?.lecturers ?? 0, icon: ShieldCheck, tint: 'green' },
            { label: 'Departments', value: adminStats?.departments ?? 0, icon: ClipboardList, tint: 'amber' },
            { label: 'Total claims', value: adminStats?.claims ?? 0, icon: FileText, tint: 'rose' }
          ] : staff ? [
            { label: 'Assigned claims', value: claims.length, icon: ClipboardList, tint: 'blue' },
            { label: 'Awaiting action', value: pending, icon: Activity, tint: 'amber' },
            { label: 'Resolved', value: resolved, icon: CheckCircle2, tint: 'green' },
            { label: 'Needs attention', value: rejected, icon: ShieldCheck, tint: 'rose' }
          ] : [
            { label: 'Total claims', value: claims.length, icon: ClipboardList, tint: 'blue' },
            { label: 'Pending', value: pending, icon: Activity, tint: 'amber' },
            { label: 'Under review', value: underReview, icon: ShieldCheck, tint: 'violet' },
            { label: 'Resolved', value: resolved, icon: CheckCircle2, tint: 'green' }
          ]).map(({ label, value, icon: Icon, tint }) => <article className="stat-card" key={label}><div className={`stat-icon ${tint}`}><Icon size={19} /></div><div className="stat-label">{label}</div><div className="stat-value">{loading ? '—' : value}</div><div className="stat-foot">Across your claims</div></article>)}
        </div>

        {user.role === 'admin' && <section className="admin-management">
          <div className="admin-section-heading"><div><div className="form-eyebrow">SYSTEM SETUP</div><h2>Administration</h2><p>Manage the directory, accounts, and system activity.</p></div></div>
          <div className="admin-forms-grid">
            <form className="admin-form-card" onSubmit={createDepartment}><h3>Add department</h3><label>School<input required value={departmentForm.school} onChange={e => setDepartmentForm({ ...departmentForm, school: e.target.value })} placeholder="School name" /></label><label>Department name<input required value={departmentForm.departmentName} onChange={e => setDepartmentForm({ ...departmentForm, departmentName: e.target.value })} placeholder="Department name" /></label><button className="button button-small">Create department</button></form>
            <form className="admin-form-card" onSubmit={createCourse}><h3>Add course unit</h3><label>Department<select required value={courseForm.department} onChange={e => setCourseForm({ ...courseForm, department: e.target.value })}><option value="">Select department</option>{departments.map(dep => <option key={dep._id} value={dep._id}>{dep.departmentName}</option>)}</select></label><div className="admin-inline-fields"><label>Course code<input required value={courseForm.courseCode} onChange={e => setCourseForm({ ...courseForm, courseCode: e.target.value })} placeholder="CSC 204" /></label><label>Academic year<input value={courseForm.academicYear} onChange={e => setCourseForm({ ...courseForm, academicYear: e.target.value })} placeholder="2025/2026" /></label></div><label>Course title<input required value={courseForm.courseTitle} onChange={e => setCourseForm({ ...courseForm, courseTitle: e.target.value })} placeholder="Course title" /></label><button className="button button-small">Create course unit</button></form>
          </div>
          <section className="admin-table-card"><div className="admin-table-heading"><div><h3>User accounts</h3><p>Change roles or deactivate access. Staff roles should only be assigned to approved staff.</p></div></div><div className="table-overflow"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>DEPARTMENT</th><th>ROLE</th><th>ACCOUNT</th></tr></thead><tbody>{adminUsers.map(account => <tr key={account._id}><td><strong>{account.fullName}</strong></td><td>{account.email}</td><td>{account.department || '—'}</td><td><select className="action-select" value={account.role} onChange={e => updateUserRole(account._id, e.target.value)}><option value="student">Student</option><option value="lecturer">Lecturer</option><option value="hod">Department officer</option><option value="registry">Registry officer</option><option value="admin">Administrator</option></select></td><td>{account.isActive ? <button className="deactivate-button" disabled={account._id === user.id} onClick={() => deactivateUser(account)}>Deactivate</button> : <span className="account-inactive">Inactive</span>}</td></tr>)}</tbody></table></div></section>
          <section className="admin-table-card"><div className="admin-table-heading"><div><h3>Recent audit activity</h3><p>Latest recorded administrative and claim actions.</p></div></div>{adminLogs.length ? <div className="audit-list">{adminLogs.slice(0, 6).map(log => <div className="audit-row" key={log._id}><span className="activity-dot" /><span><strong>{log.action}</strong><small>{log.user?.fullName || 'System'} · {log.description || log.claim?.claimReference || 'Record updated'}</small></span><time>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(log.createdAt))}</time></div>)}</div> : <div className="widget-empty audit-empty">Audit entries will appear as actions are recorded.</div>}</section>
        </section>}

        {showForm && user.role === 'student' && <section className="claim-form-card">
          <div className="card-heading"><div><div className="form-eyebrow">NEW REQUEST</div><h2>Submit a missing marks claim</h2><p>Enter the unit details and explain which mark is missing.</p></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={19} /></button></div>
          <form onSubmit={submitClaim}>
            <div className="claim-form-grid">
              <label>Course unit code<input name="courseUnitCode" required placeholder="e.g. CSC 204" /></label>
              <label>Course unit title<input name="courseUnitTitle" required placeholder="Course title" /></label>
              <label>Assessment type<select name="assessmentType" required defaultValue=""><option value="" disabled>Select assessment</option>{['CAT 1', 'CAT 2', 'Practical Assessment', 'Final Examination', 'Complete Missing Unit Result'].map(x => <option key={x}>{x}</option>)}</select></label>
              <label>Academic year<input name="academicYear" required placeholder="e.g. 2025/2026" /></label>
              <label>Semester<input name="semester" required placeholder="e.g. Semester 1" /></label>
              <label>Department<select name="department" required defaultValue=""><option value="" disabled>Select department</option>{departments.map(d => <option key={d._id} value={d._id}>{d.departmentName}</option>)}{departments.length === 0 && <option value={user.department}>{user.department}</option>}</select></label>
              <label>Lecturer name (if known)<input name="lecturerName" placeholder="Lecturer's name" /></label>
              <label>Date issue discovered<input name="discoveredAt" type="date" /></label>
              <label className="full-span">Describe the issue<textarea name="description" rows="4" required placeholder="Tell us what happened and any relevant details…" /></label>
              <label className="full-span">Supporting documents <span className="field-hint">PDF, JPG or PNG · up to 5 MB each (maximum 5 files)</span><input name="documents" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple /></label>
            </div>
            <div className="form-actions"><span>Only authorized university staff can access your claim.</span><button className="button"><FilePlus2 size={17} /> Submit claim</button></div>
          </form>
        </section>}

        <section className="claims-panel">
          <div className="panel-heading"><div><h2>{staff ? 'Claims requiring attention' : 'Recent complaints'}</h2><p>Review claim progress and recent changes.</p></div><div className="table-actions"><label className="search-field"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search claims" /></label><button className="filter-button" onClick={exportClaims} disabled={!filtered.length}><ArrowDownToLine size={16} /> Export CSV</button></div></div>
          {loading ? <div className="table-empty"><span className="spinner" /> Loading claims…</div> : filtered.length ? <div className="table-overflow"><table><thead><tr><th>CLAIM REFERENCE</th><th>COURSE UNIT</th>{staff && <th>STUDENT</th>}<th>ASSESSMENT</th><th>SUBMITTED</th><th>STATUS</th>{staff && <th>ACTION</th>}</tr></thead><tbody>{filtered.map(claim => <tr key={claim._id}><td><button className="claim-ref-button" onClick={() => openClaim(claim._id)}><strong className="claim-ref">{claim.claimReference}</strong></button></td><td><strong>{claim.courseUnitCode}</strong><small className="table-sub">{claim.courseUnitTitle}</small></td>{staff && <td>{claim.student?.fullName}<small className="table-sub">{claim.student?.registrationNumber}</small></td>}<td>{claim.assessmentType}</td><td>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(claim.createdAt))}</td><td><span className={`status-badge ${statusClass(claim.currentStatus)}`}><i />{claim.currentStatus}</span></td>{staff && <td>{user.role === 'hod' && claim.currentStatus === 'Submitted' ? <select className="action-select" value="" onChange={e => e.target.value && assignClaim(claim, e.target.value)} aria-label="Assign claim to lecturer"><option value="">Assign…</option>{lecturers.map(lecturer => <option key={lecturer._id} value={lecturer._id}>{lecturer.fullName}</option>)}</select> : <select className="action-select" value="" disabled={!statusOptions(claim).length} onChange={e => e.target.value && changeStatus(claim, e.target.value)} aria-label="Update claim status"><option value="">{statusOptions(claim).length ? 'Update…' : 'No action'}</option>{statusOptions(claim).map(status => <option key={status}>{status}</option>)}</select>}</td>}</tr>)}</tbody></table></div> : <div className="table-empty"><div className="empty-icon"><FileText size={22} /></div><strong>{query ? 'No matching claims' : 'No claims yet'}</strong><span>{query ? 'Try another search.' : staff ? 'Claims assigned to you will appear here.' : 'When you submit a claim, you can follow its progress here.'}</span>{!query && user.role === 'student' && <button className="text-link" onClick={() => setShowForm(true)}>Submit your first claim <ArrowRight size={16} /></button>}</div>}
        </section>

        <section className="bottom-widgets"><div className="widget-card"><div className="widget-heading"><div><h3>Recent activity</h3><p>Your latest claim updates</p></div><Activity size={18} /></div>{claims.slice(0, 3).map(c => <div className="activity-item" key={c._id}><span className="activity-dot" /><span><strong>{c.claimReference}</strong><small>Status: {c.currentStatus}</small></span><time>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(c.updatedAt))}</time></div>)}{!claims.length && <div className="widget-empty">Your claim activity will appear here.</div>}</div><div className="widget-card"><div className="widget-heading"><div><h3>Notifications</h3><p>Messages about your claims</p></div><Bell size={18} /></div>{notifications.slice(0, 3).map(n => <button className="notification-item notification-button" key={n._id} onClick={() => markRead(n)}><span className={n.isRead ? 'notification-marker read' : 'notification-marker'} /><span><strong>{n.title}</strong><small>{n.message}</small></span></button>)}{!notifications.length && <div className="widget-empty">You’re all caught up. New updates will appear here.</div>}</div></section>
        <footer className="dashboard-footer"><span>Maseno University · Student services</span><Link to="/">Return to public site <ArrowRight size={14} /></Link></footer>
      </div>
      {selectedClaim && <div className="modal-backdrop" role="presentation" onClick={event => event.target === event.currentTarget && setSelectedClaim(null)}><section className="claim-detail-modal" role="dialog" aria-modal="true" aria-labelledby="claim-detail-title"><div className="detail-header"><div><div className="form-eyebrow">{selectedClaim.claimReference}</div><h2 id="claim-detail-title">{selectedClaim.courseUnitCode} · {selectedClaim.assessmentType}</h2><p>{selectedClaim.courseUnitTitle} · {selectedClaim.semester} · {selectedClaim.academicYear}</p></div><button className="icon-button" onClick={() => setSelectedClaim(null)} aria-label="Close details"><X size={19} /></button></div><div className="detail-body"><div className="detail-column"><h3>Claim information</h3><div className="detail-status"><span className={`status-badge ${statusClass(selectedClaim.currentStatus)}`}><i />{selectedClaim.currentStatus}</span><span>{selectedClaim.claimReference}</span></div><p className="detail-description">{selectedClaim.description}</p>{selectedClaim.resolutionRemarks && <div className="detail-note"><strong>Latest remarks</strong><p>{selectedClaim.resolutionRemarks}</p></div>}<h3>Supporting documents</h3>{selectedClaim.supportingDocuments?.length ? selectedClaim.supportingDocuments.map(file => <button className="evidence-link" key={file._id} onClick={() => downloadEvidence(file)}><FileText size={16} />{file.fileName}<ArrowDownToLine size={15} /></button>) : <p className="widget-empty">No documents attached.</p>}</div><div className="detail-column"><h3>Progress history</h3><div className="timeline">{[...(selectedClaim.timeline || [])].reverse().map((entry, index) => <div className="timeline-entry" key={`${entry._id || index}`}><span className="timeline-dot" /><div><strong>{entry.newStatus}</strong><small>{entry.user?.fullName || 'System'} · {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.changedAt))}</small>{entry.comments && <p>{entry.comments}</p>}</div></div>)}</div></div></div></section></div>}
    </main>
  </div>;
}
