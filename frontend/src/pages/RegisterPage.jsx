import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../services/api.js';

const initialForm = { fullName: '', registrationNumber: '', email: '', phone: '', school: '', department: '', programme: '', yearOfStudy: '', password: '', confirmPassword: '' };
export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [departments, setDepartments] = useState([]);
  useEffect(() => {
    api.get('/public/departments').then(({ data }) => setDepartments(data)).catch(() => setError('University departments are currently unavailable. Please try again later.'));
  }, []);
  const schools = [...new Set(departments.map(department => department.school))];
  const availableDepartments = departments.filter(department => department.school === form.school);
  function update(event) { setForm({ ...form, [event.target.name]: event.target.value }); }
  async function submit(event) {
    event.preventDefault(); setError('');
    if (form.password.length < 8) { setError('Use a password with at least 8 characters.'); return; }
    if (form.password !== form.confirmPassword) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try {
      const { confirmPassword, ...details } = form;
      await register({ ...details, yearOfStudy: Number(details.yearOfStudy) });
      navigate('/dashboard');
    } catch (err) { setError(err.response?.data?.message || 'Unable to create your account. Please try again.'); }
    finally { setBusy(false); }
  }
  return <main className="register-page">
    <header className="register-header"><Link to="/" className="brand"><span className="brand-mark"><GraduationCap size={24} /></span><span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services portal</small></span></Link><Link to="/login" className="register-signin">Already registered? <strong>Sign in</strong></Link></header>
    <section className="register-card">
      <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to home</Link>
      <div className="form-eyebrow">STUDENT ACCOUNT</div><h1>Create your account</h1><p className="form-intro">Register with your university details to submit and track a claim.</p>
      <form onSubmit={submit}>
        {error && <div className="form-alert">{error}</div>}
        <div className="form-grid">
          <label>Full name<input name="fullName" autoComplete="name" required value={form.fullName} onChange={update} placeholder="As shown in university records" /></label>
          <label>Registration number<input name="registrationNumber" required value={form.registrationNumber} onChange={update} placeholder="e.g. MAS/01/2024" /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required value={form.email} onChange={update} placeholder="University or personal email" /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={update} placeholder="+254…" /></label>
          <label>School<select name="school" required value={form.school} onChange={event => setForm({ ...form, school: event.target.value, department: '' })}><option value="">Select school</option>{schools.map(school => <option key={school}>{school}</option>)}</select></label>
          <label>Department<select name="department" required value={form.department} onChange={event => setForm({ ...form, department: event.target.value })}><option value="">Select department</option>{availableDepartments.map(department => <option key={department._id}>{department.departmentName}</option>)}</select></label>
          <label>Programme / course<input name="programme" required value={form.programme} onChange={update} placeholder="Your programme" /></label>
          <label>Year of study<select name="yearOfStudy" required value={form.yearOfStudy} onChange={update}><option value="">Select year</option>{[1, 2, 3, 4, 5, 6].map(year => <option key={year} value={year}>Year {year}</option>)}</select></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" minLength="8" required value={form.password} onChange={update} placeholder="At least 8 characters" /></label>
          <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" required value={form.confirmPassword} onChange={update} placeholder="Enter password again" /></label>
        </div>
        <div className="register-foot"><p>Staff accounts are created or approved by an authorized administrator.</p><button className="button" disabled={busy}>{busy ? 'Creating account…' : <>Create account <ArrowRight size={17} /></>}</button></div>
      </form>
    </section>
    <footer className="register-footer">Your details are used only to support academic claim processing.</footer>
  </main>;
}
