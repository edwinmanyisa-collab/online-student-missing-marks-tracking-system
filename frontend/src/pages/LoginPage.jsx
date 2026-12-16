import React from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, LockKeyhole, Mail } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await login(form); navigate('/dashboard'); }
    catch (err) { setError(err.response?.data?.message || 'Unable to sign in. Please try again.'); }
    finally { setBusy(false); }
  }
  return <main className="auth-page">
    <div className="auth-side">
      <Link to="/" className="auth-back"><ArrowLeft size={17} /> Back to home</Link>
      <div className="auth-brand"><span className="brand-mark"><GraduationCap size={25} /></span><span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services portal</small></span></div>
      <div className="auth-side-copy"><div className="eyebrow eyebrow-light">YOUR ACADEMIC SUPPORT, ONLINE</div><h1>Good to have<br />you back.</h1><p>Sign in to follow your missing marks claim and stay up to date with its progress.</p></div>
      <div className="auth-side-bottom">A clear path from claim to resolution.</div>
    </div>
    <section className="auth-form-wrap">
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-tabs" role="tablist" aria-label="Account access">
          <Link className="auth-tab active" to="/login" aria-current="page">Login</Link>
          <Link className="auth-tab" to="/register">Register</Link>
        </div>
        <div className="form-eyebrow">STUDENT & STAFF ACCESS</div><h2>Welcome back!</h2><p className="form-intro">Login to your account using your registered email address.</p>
        {error && <div className="form-alert">{error}</div>}
        <label>Email address<span className="input-wrap"><Mail size={18} /><input type="email" autoComplete="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></span></label>
        <label>Password<span className="input-wrap"><LockKeyhole size={18} /><input type="password" autoComplete="current-password" required value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" /></span></label>
        <button className="button auth-submit" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <ArrowRight size={17} /></>}</button>
        <div className="auth-switch">New to the portal? <Link to="/register">Create a student account</Link></div>
        <div className="auth-notice"><LockKeyhole size={16} /><span>Your account and academic information are protected.</span></div>
      </form>
    </section>
  </main>;
}
