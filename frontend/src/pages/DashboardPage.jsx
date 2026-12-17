import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownToLine, ArrowRight, BarChart3, Bell, BookOpen, CheckCircle2, CircleHelp, ClipboardList, Clock3, FilePlus2, FileText, LayoutDashboard, LogOut, Menu, Search, Settings, ShieldCheck, Users, X } from 'lucide-react';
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
  const [activeView, setActiveView] = useState('dashboard');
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
  const departmentBreakdown = useMemo(() => {
    const totals = new Map();
    claims.forEach(claim => {
      const name = typeof claim.department === 'string' ? claim.department : claim.department?.departmentName || 'Unassigned';
      totals.set(name, (totals.get(name) || 0) + 1);
    });
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [claims]);

  async function signOut() { await logout(); navigate('/'); }
  async function submitClaim(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const { data } = await api.post('/claims', formData);
      setNotice(`Claim ${data.claimReference} submitted successfully.`);
      event.currentTarget.reset(); setActiveView('dashboard'); await load();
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
      setActiveView('tracking');
      setMobileNav(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setNotice(err.response?.data?.message || 'Could not open claim details.'); }
  }
  function navigateView(view) {
    setActiveView(view);
    setMobileNav(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
  const pageTitle = {
    dashboard: user.role === 'student' ? 'Student Dashboard' : `${roleNames[user.role] || 'User'} Dashboard`,
    submit: 'Submit Missing Marks Claim',
    claims: staff ? 'Claims Inbox' : 'My Claims',
    tracking: 'Claim Tracking',
    notifications: 'Notifications',
    users: 'User Accounts',
    departments: 'Departments',
    courses: 'Course Units',
    reports: 'Claims Reports',
    audit: 'Recent Activity',
    profile: user.role === 'admin' ? 'Settings' : 'My Profile'
  }[activeView] || 'Dashboard';
  const claimsPanel = <section className="claims-panel">
    <div className="panel-heading">
      <div><h2>{staff ? 'Claims requiring attention' : 'Recent complaints'}</h2><p>Review claim progress and recent changes.</p></div>
      <div className="table-actions">
        <label className="search-field"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search claims" /></label>
        <button className="filter-button" onClick={exportClaims} disabled={!filtered.length}><ArrowDownToLine size={16} /> Export CSV</button>
      </div>
    </div>
    {loading ? <div className="table-empty"><span className="spinner" /> Loading claims…</div> : filtered.length ? <div className="table-overflow">
      <table>
        <thead><tr><th>CLAIM REFERENCE</th><th>COURSE UNIT</th>{staff && <th>STUDENT</th>}<th>ASSESSMENT</th><th>SUBMITTED</th><th>STATUS</th>{staff && <th>ACTION</th>}</tr></thead>
        <tbody>{filtered.map(claim => <tr key={claim._id}>
          <td><button className="claim-ref-button" onClick={() => openClaim(claim._id)}><strong className="claim-ref">{claim.claimReference}</strong></button></td>
          <td><strong>{claim.courseUnitCode}</strong><small className="table-sub">{claim.courseUnitTitle}</small></td>
          {staff && <td>{claim.student?.fullName}<small className="table-sub">{claim.student?.registrationNumber}</small></td>}
          <td>{claim.assessmentType}</td>
          <td>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(claim.createdAt))}</td>
          <td><span className={`status-badge ${statusClass(claim.currentStatus)}`}><i />{claim.currentStatus}</span></td>
          {staff && <td>{user.role === 'hod' && claim.currentStatus === 'Submitted'
            ? <select className="action-select" value="" onChange={e => e.target.value && assignClaim(claim, e.target.value)} aria-label="Assign claim to lecturer"><option value="">Assign…</option>{lecturers.map(lecturer => <option key={lecturer._id} value={lecturer._id}>{lecturer.fullName}</option>)}</select>
            : <select className="action-select" value="" disabled={!statusOptions(claim).length} onChange={e => e.target.value && changeStatus(claim, e.target.value)} aria-label="Update claim status"><option value="">{statusOptions(claim).length ? 'Update…' : 'No action'}</option>{statusOptions(claim).map(status => <option key={status}>{status}</option>)}</select>}</td>}
        </tr>)}</tbody>
      </table>
    </div> : <div className="table-empty"><div className="empty-icon"><FileText size={22} /></div><strong>{query ? 'No matching claims' : 'No claims yet'}</strong><span>{query ? 'Try another search.' : staff ? 'Claims assigned to you will appear here.' : 'When you submit a claim, you can follow its progress here.'}</span>{!query && user.role === 'student' && <button className="text-link" onClick={() => navigateView('submit')}>Submit your first claim <ArrowRight size={16} /></button>}</div>}
  </section>;
  const departmentMaximum = Math.max(1, ...departmentBreakdown.map(([, count]) => count));
  return <div className="dashboard-shell">
    <aside className={`dashboard-sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <Link className="brand dashboard-brand" to="/"><span className="brand-mark"><BookOpen size={22} /></span><span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services</small></span></Link>
      <div className="sidebar-label">MAIN MENU</div>
      <button className={`sidebar-link ${activeView === 'dashboard' ? 'active' : ''}`} onClick={() => navigateView('dashboard')}><LayoutDashboard size={18} /> Dashboard</button>
      {user.role === 'student' && <button className={`sidebar-link ${activeView === 'submit' ? 'active' : ''}`} onClick={() => navigateView('submit')}><FilePlus2 size={18} /> Submit Claim</button>}
      <button className={`sidebar-link ${activeView === 'claims' ? 'active' : ''}`} onClick={() => navigateView('claims')}><ClipboardList size={18} /> {staff ? 'Claims Inbox' : 'My Claims'}<span className="side-count">{claims.length}</span></button>
      <button className={`sidebar-link ${activeView === 'tracking' ? 'active' : ''}`} onClick={() => claims[0] ? openClaim(claims[0]._id) : navigateView('tracking')}><Activity size={18} /> Track Status</button>
      <button className={`sidebar-link ${activeView === 'notifications' ? 'active' : ''}`} onClick={() => navigateView('notifications')}><Bell size={18} /> Notifications{notifications.filter(n => !n.isRead).length > 0 && <span className="notification-dot" />}</button>
      {user.role === 'admin' && <>
        <div className="sidebar-label">ADMINISTRATION</div>
        <button className={`sidebar-link ${activeView === 'users' ? 'active' : ''}`} onClick={() => navigateView('users')}><Users size={18} /> Users</button>
        <button className={`sidebar-link ${activeView === 'departments' ? 'active' : ''}`} onClick={() => navigateView('departments')}><BookOpen size={18} /> Departments</button>
        <button className={`sidebar-link ${activeView === 'courses' ? 'active' : ''}`} onClick={() => navigateView('courses')}><ClipboardList size={18} /> Course Units</button>
        <button className={`sidebar-link ${activeView === 'reports' ? 'active' : ''}`} onClick={() => navigateView('reports')}><FileText size={18} /> Reports</button>
        <button className={`sidebar-link ${activeView === 'audit' ? 'active' : ''}`} onClick={() => navigateView('audit')}><Activity size={18} /> Audit Logs</button>
      </>}
      <div className="sidebar-bottom">
        <div className="sidebar-help"><CircleHelp size={18} /><div><strong>Need help?</strong><small>Contact your department</small></div></div>
        <button className={`sidebar-link profile-link ${activeView === 'profile' ? 'active' : ''}`} onClick={() => navigateView('profile')}>{user.role === 'admin' ? <Settings size={18} /> : <Users size={18} />}{user.role === 'admin' ? 'Settings' : 'My Profile'}</button>
        <button className="sidebar-logout" onClick={signOut}><LogOut size={17} /> Logout</button>
        <div className="sidebar-profile"><span className="profile-avatar">{user.fullName.split(' ').map(n => n[0]).slice(0, 2).join('')}</span><span><strong>{user.fullName}</strong><small>{roleNames[user.role] || user.role}</small></span></div>
      </div>
    </aside>
    {mobileNav && <button className="sidebar-scrim" onClick={() => setMobileNav(false)} aria-label="Close menu"><X /></button>}
    <main className="dashboard-main">
      <header className="dashboard-topbar"><button className="dash-mobile-toggle" onClick={() => setMobileNav(!mobileNav)} aria-label="Open menu"><Menu size={20} /></button><div className="breadcrumb">Workspace <span>/</span> <strong>{pageTitle}</strong></div><div className="topbar-actions"><span className="today-label">{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date())}</span><button className="icon-button" onClick={() => navigateView('notifications')} aria-label="Notifications"><Bell size={19} />{notifications.some(n => !n.isRead) && <i />}</button><span className="topbar-avatar">{user.fullName[0]}</span><span className="topbar-user"><strong>{user.fullName}</strong><small>{roleNames[user.role] || user.role}</small></span></div></header>
      <div className="dashboard-content">
        {activeView === 'dashboard' && <div className="welcome-row"><div><div className="form-eyebrow">{roleNames[user.role]?.toUpperCase()} WORKSPACE</div><h1>{pageTitle}</h1><p>Welcome back, {user.fullName}{user.registrationNumber ? ` (${user.registrationNumber})` : ''}</p></div>{user.role === 'student' && <button className="button" onClick={() => navigateView('submit')}><FilePlus2 size={17} /> Submit a claim</button>}</div>}
        {!['dashboard', 'submit', 'tracking'].includes(activeView) && <div className="welcome-row"><div><div className="form-eyebrow">{roleNames[user.role]?.toUpperCase()} WORKSPACE</div><h1>{pageTitle}</h1><p>Review and manage your academic claim information.</p></div></div>}
        {error && <div className="form-alert">{error} <button className="inline-button" onClick={load}>Try again</button></div>}
        {notice && <div className="notice-banner"><CheckCircle2 size={18} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}
        {activeView === 'dashboard' && <div className="stats-grid">
          {(user.role === 'admin' ? [
            { label: 'Total users', value: adminStats?.users ?? 0, icon: Users, tint: 'blue' },
            { label: 'Total claims', value: adminStats?.claims ?? 0, icon: FileText, tint: 'green' },
            { label: 'Resolved', value: resolved, icon: CheckCircle2, tint: 'amber' },
            { label: 'Pending', value: pending, icon: Clock3, tint: 'violet' }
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
          ]).map(({ label, value, icon: Icon, tint }) => <article className="stat-card" key={label}><div className={`stat-icon ${tint}`}><Icon size={19} /></div><div className="stat-label">{label}</div><div className="stat-value">{loading ? '—' : value}</div><div className="stat-foot">{user.role === 'admin' ? 'System overview' : 'Across your claims'}</div></article>)}
        </div>}

        {user.role === 'admin' && activeView === 'dashboard' && <section className="admin-overview-grid">
          <article className="admin-chart-card">
            <div className="admin-card-heading"><div><h2>Claims by Department</h2><p>Submitted claims across the university</p></div><BarChart3 size={19} /></div>
            {departmentBreakdown.length ? <div className="department-chart" aria-label="Claims by department bar chart">
              {departmentBreakdown.map(([departmentName, count], index) => <div className="department-chart-column" key={departmentName} title={`${departmentName}: ${count} claims`}>
                <strong>{count}</strong><div className="department-chart-track"><span className={`department-chart-bar shade-${index % 5}`} style={{ height: `${Math.max(8, count / departmentMaximum * 100)}%` }} /></div><small>{departmentName}</small>
              </div>)}
            </div> : <div className="chart-empty">{loading ? 'Loading claim data…' : 'Department claim data will appear here.'}</div>}
          </article>
          <article className="admin-recent-card">
            <div className="admin-card-heading"><div><h2>Recent Activity</h2><p>Latest system updates</p></div><button className="admin-view-all" onClick={() => navigateView('audit')}>View All <ArrowRight size={14} /></button></div>
            {adminLogs.slice(0, 4).map(log => <div className="admin-recent-row" key={log._id}><span className="admin-activity-icon"><Activity size={15} /></span><span><strong>{log.action}</strong><small>{log.user?.fullName || 'System'} · {log.description || log.claim?.claimReference || 'Record updated'}</small></span><time>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(log.createdAt))}</time></div>)}
            {!adminLogs.length && <div className="chart-empty">New system activity will appear here.</div>}
          </article>
        </section>}

        {user.role === 'admin' && activeView === 'departments' && <section className="admin-management">
          <div className="admin-section-heading"><div><div className="form-eyebrow">SYSTEM DIRECTORY</div><h2>Departments</h2><p>Manage schools and their departments.</p></div></div>
          <form className="admin-form-card admin-single-form" onSubmit={createDepartment}><h3>Add department</h3><div className="admin-inline-fields"><label>School<input required value={departmentForm.school} onChange={e => setDepartmentForm({ ...departmentForm, school: e.target.value })} placeholder="School name" /></label><label>Department name<input required value={departmentForm.departmentName} onChange={e => setDepartmentForm({ ...departmentForm, departmentName: e.target.value })} placeholder="Department name" /></label></div><button className="button button-small">Create department</button></form>
          <div className="department-list">{departments.map(dep => <article className="department-list-item" key={dep._id}><BookOpen size={17} /><span><strong>{dep.departmentName}</strong><small>{dep.school}</small></span></article>)}</div>
        </section>}

        {user.role === 'admin' && activeView === 'courses' && <section className="admin-management">
          <div className="admin-section-heading"><div><div className="form-eyebrow">ACADEMIC DIRECTORY</div><h2>Course Units</h2><p>Add course units to the university directory.</p></div></div>
          <form className="admin-form-card admin-single-form" onSubmit={createCourse}><h3>Add course unit</h3><label>Department<select required value={courseForm.department} onChange={e => setCourseForm({ ...courseForm, department: e.target.value })}><option value="">Select department</option>{departments.map(dep => <option key={dep._id} value={dep._id}>{dep.departmentName}</option>)}</select></label><div className="admin-inline-fields"><label>Course code<input required value={courseForm.courseCode} onChange={e => setCourseForm({ ...courseForm, courseCode: e.target.value })} placeholder="CIT 309" /></label><label>Academic year<input value={courseForm.academicYear} onChange={e => setCourseForm({ ...courseForm, academicYear: e.target.value })} placeholder="2025/2026" /></label></div><label>Course title<input required value={courseForm.courseTitle} onChange={e => setCourseForm({ ...courseForm, courseTitle: e.target.value })} placeholder="Course title" /></label><button className="button button-small">Create course unit</button></form>
        </section>}

        {user.role === 'admin' && activeView === 'users' && <section className="admin-table-card admin-view-card">
          <div className="admin-table-heading"><div><h3>User accounts</h3><p>Change roles or deactivate access. Staff roles should only be assigned to approved staff.</p></div></div>
          <div className="table-overflow"><table><thead><tr><th>NAME</th><th>EMAIL</th><th>DEPARTMENT</th><th>ROLE</th><th>ACCOUNT</th></tr></thead><tbody>{adminUsers.map(account => <tr key={account._id}><td><strong>{account.fullName}</strong></td><td>{account.email}</td><td>{account.department || '—'}</td><td><select className="action-select" value={account.role} onChange={e => updateUserRole(account._id, e.target.value)}><option value="student">Student</option><option value="lecturer">Lecturer</option><option value="hod">Department officer</option><option value="registry">Registry officer</option><option value="admin">Administrator</option></select></td><td>{account.isActive ? <button className="deactivate-button" disabled={account._id === user.id} onClick={() => deactivateUser(account)}>Deactivate</button> : <span className="account-inactive">Inactive</span>}</td></tr>)}</tbody></table></div>
        </section>}

        {user.role === 'admin' && activeView === 'audit' && <section className="admin-table-card admin-view-card">
          <div className="admin-table-heading"><div><h3>Recent audit activity</h3><p>Latest recorded administrative and claim actions.</p></div></div>
          {adminLogs.length ? <div className="audit-list">{adminLogs.map(log => <div className="audit-row" key={log._id}><span className="activity-dot" /><span><strong>{log.action}</strong><small>{log.user?.fullName || 'System'} · {log.description || log.claim?.claimReference || 'Record updated'}</small></span><time>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(log.createdAt))}</time></div>)}</div> : <div className="widget-empty audit-empty">Audit entries will appear as actions are recorded.</div>}
        </section>}

        {activeView === 'submit' && user.role === 'student' && <section className="claim-form-card claim-submit-page">
          <div className="claim-page-heading"><div><div className="form-eyebrow">STUDENT SERVICES</div><h1>Submit Missing Marks Claim</h1><p>Provide your course information and tell us which mark is missing.</p></div></div>
          <form onSubmit={submitClaim}>
            <section className="claim-form-section">
              <h2>1. Student Information</h2>
              <div className="claim-form-grid">
                <label>Full Name<input value={user.fullName || ''} readOnly /></label>
                <label>Registration Number<input value={user.registrationNumber || ''} readOnly /></label>
                <label>School<input value={user.school || ''} readOnly /></label>
                <label>Department<select name="department" required defaultValue={user.department || ''}><option value="" disabled>Select department</option>{departments.map(department => <option key={department._id} value={department.departmentName}>{department.departmentName}</option>)}{user.department && !departments.some(department => department.departmentName === user.department) && <option value={user.department}>{user.department}</option>}</select></label>
              </div>
            </section>
            <section className="claim-form-section">
              <h2>2. Course Information</h2>
              <div className="claim-form-grid">
                <label>Course Unit Code<input name="courseUnitCode" required placeholder="e.g. CIT 309" /></label>
                <label>Course Unit Title<input name="courseUnitTitle" required placeholder="e.g. Database Systems" /></label>
                <label>Academic Year<input name="academicYear" required placeholder="e.g. 2024/2025" /></label>
                <label>Semester<input name="semester" required placeholder="e.g. Second Semester" /></label>
              </div>
            </section>
            <section className="claim-form-section">
              <h2>3. Missing Mark Details</h2>
              <fieldset className="assessment-fieldset">
                <legend>Select the missing assessment</legend>
                <div className="assessment-options">{['CAT 1', 'CAT 2', 'Practical Assessment', 'Final Examination', 'Complete Missing Unit Result'].map(type => <label className="assessment-option" key={type}><input type="radio" name="assessmentType" value={type} required /><span>{type}</span></label>)}</div>
              </fieldset>
              <div className="claim-form-grid">
                <label>Lecturer name (if known)<input name="lecturerName" placeholder="Lecturer's name" /></label>
                <label>Date issue discovered<input name="discoveredAt" type="date" /></label>
                <label className="full-span">Description<textarea name="description" rows="3" required placeholder="Describe the missing mark and any relevant details…" /></label>
                <div className="full-span">
                  <label className="upload-label">Supporting Document <span className="field-hint">PDF, JPG or PNG · up to 5 MB each (maximum 5 files)</span></label>
                  <label className="upload-dropzone"><FileText size={23} /><strong>Choose files to upload</strong><span>Click to browse documents from your device</span><input name="documents" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple /></label>
                </div>
              </div>
            </section>
            <div className="form-actions"><span>Only authorized university staff can access your claim.</span><div className="claim-form-buttons"><button className="button" type="submit"><FilePlus2 size={17} /> Submit Claim</button><button className="filter-button" type="reset">Reset</button></div></div>
          </form>
        </section>}

        {(activeView === 'claims' || activeView === 'reports' || (activeView === 'dashboard' && user.role !== 'admin')) && claimsPanel}

        {activeView === 'dashboard' && user.role !== 'admin' && <section className="bottom-widgets"><div className="widget-card"><div className="widget-heading"><div><h3>Recent activity</h3><p>Your latest claim updates</p></div><Activity size={18} /></div>{claims.slice(0, 3).map(c => <div className="activity-item" key={c._id}><span className="activity-dot" /><span><strong>{c.claimReference}</strong><small>Status: {c.currentStatus}</small></span><time>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(c.updatedAt))}</time></div>)}{!claims.length && <div className="widget-empty">Your claim activity will appear here.</div>}</div><div className="widget-card"><div className="widget-heading"><div><h3>Notifications</h3><p>Messages about your claims</p></div><Bell size={18} /></div>{notifications.slice(0, 3).map(n => <button className="notification-item notification-button" key={n._id} onClick={() => markRead(n)}><span className={n.isRead ? 'notification-marker read' : 'notification-marker'} /><span><strong>{n.title}</strong><small>{n.message}</small></span></button>)}{!notifications.length && <div className="widget-empty">You’re all caught up. New updates will appear here.</div>}</div></section>}

        {activeView === 'tracking' && <section className="tracking-page">
          <div className="tracking-page-heading">
            <div><div className="form-eyebrow">STUDENT SERVICES</div><h1>Claim Tracking</h1><p>Follow your missing-mark claim through each review stage.</p></div>
            <label className="tracking-claim-picker">Choose a claim<select value={selectedClaim?._id || ''} onChange={event => event.target.value && openClaim(event.target.value)}><option value="" disabled>Select claim</option>{claims.map(claim => <option value={claim._id} key={claim._id}>{claim.claimReference} · {claim.courseUnitCode}</option>)}</select></label>
          </div>
          {selectedClaim ? <>
            <div className="tracking-reference-banner"><span><small>Your Claim Reference</small><strong>{selectedClaim.claimReference}</strong></span><span className={`status-badge ${statusClass(selectedClaim.currentStatus)}`}><i />{selectedClaim.currentStatus}</span></div>
            <div className="tracking-content-grid">
              <section className="tracking-timeline-card">
                <h2>Progress Timeline</h2>
                <div className="tracking-timeline">{[...(selectedClaim.timeline || [])].sort((a, b) => new Date(a.changedAt) - new Date(b.changedAt)).map((entry, index, entries) => <article className={`tracking-step ${index === entries.length - 1 ? 'current' : 'complete'}`} key={entry._id || `${entry.newStatus}-${index}`}>
                  <span className="tracking-step-marker">{index < entries.length - 1 ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}</span>
                  <div><strong>{entry.newStatus}</strong><small>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.changedAt))}</small>{entry.comments && <p>{entry.comments}</p>}</div>
                </article>)}</div>
              </section>
              <div className="tracking-side-column">
                <section className="tracking-details-card">
                  <h2>Claim Details</h2>
                  <dl>
                    <div><dt>Course Unit</dt><dd>{selectedClaim.courseUnitCode}</dd></div>
                    <div><dt>Assessment</dt><dd>{selectedClaim.assessmentType}</dd></div>
                    <div><dt>Academic Year</dt><dd>{selectedClaim.academicYear}</dd></div>
                    <div><dt>Semester</dt><dd>{selectedClaim.semester}</dd></div>
                    <div><dt>Description</dt><dd>{selectedClaim.description}</dd></div>
                    <div><dt>Last Updated</dt><dd>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(selectedClaim.updatedAt))}</dd></div>
                  </dl>
                  {selectedClaim.supportingDocuments?.length > 0 && <div className="tracking-documents"><h3>Supporting Documents</h3>{selectedClaim.supportingDocuments.map(file => <button className="evidence-link" key={file._id} onClick={() => downloadEvidence(file)}><FileText size={15} />{file.fileName}<ArrowDownToLine size={14} /></button>)}</div>}
                </section>
                <section className="tracking-comments-card"><h2>Comments</h2>{(selectedClaim.timeline || []).filter(entry => entry.comments).length ? (selectedClaim.timeline || []).filter(entry => entry.comments).slice(-3).map((entry, index) => <article className="tracking-comment" key={entry._id || index}><span className="comment-avatar">{entry.user?.fullName?.[0] || 'S'}</span><div><strong>{entry.user?.fullName || 'Academic staff'}</strong><p>{entry.comments}</p><small>{new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.changedAt))}</small></div></article>) : <div className="widget-empty">Updates from your review team will appear here.</div>}</section>
              </div>
            </div>
          </> : <div className="tracking-empty"><FileText size={23} /><strong>{loading ? 'Loading your claims…' : 'No claims to track yet'}</strong><span>When you submit a claim, its review timeline will appear here.</span>{!loading && user.role === 'student' && <button className="button" onClick={() => navigateView('submit')}>Submit a claim <ArrowRight size={16} /></button>}</div>}
        </section>}

        {activeView === 'notifications' && <section className="notifications-page-card">
          <div className="admin-section-heading"><div><div className="form-eyebrow">UPDATES</div><h2>Notifications</h2><p>Messages about your claims and account.</p></div></div>
          {notifications.length ? notifications.map(notification => <button className="notification-page-row" key={notification._id} onClick={() => markRead(notification)}><span className={notification.isRead ? 'notification-marker read' : 'notification-marker'} /><span><strong>{notification.title}</strong><small>{notification.message}</small></span><time>{new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(notification.createdAt))}</time></button>) : <div className="tracking-empty"><Bell size={23} /><strong>You’re all caught up</strong><span>New updates will appear here.</span></div>}
        </section>}

        {activeView === 'profile' && <section className="profile-page-card">
          <div className="admin-section-heading"><div><div className="form-eyebrow">ACCOUNT</div><h2>{user.role === 'admin' ? 'Account Settings' : 'My Profile'}</h2><p>Your registered account information.</p></div></div>
          <div className="profile-details-grid">
            <div><small>Full Name</small><strong>{user.fullName}</strong></div><div><small>Email Address</small><strong>{user.email}</strong></div>
            <div><small>Registration Number</small><strong>{user.registrationNumber || '—'}</strong></div><div><small>School</small><strong>{user.school || '—'}</strong></div>
            <div><small>Department</small><strong>{user.department || '—'}</strong></div><div><small>Account Role</small><strong>{roleNames[user.role] || user.role}</strong></div>
          </div>
        </section>}
        <footer className="dashboard-footer"><span>Maseno University · Student services</span><Link to="/">Return to public site <ArrowRight size={14} /></Link></footer>
      </div>
    </main>
  </div>;
}
