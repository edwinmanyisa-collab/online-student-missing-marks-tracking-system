import React from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, BellRing, BookOpenCheck, CircleHelp, Eye, FileCheck2, GraduationCap, Menu, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

const features = [
  { icon: FileCheck2, title: 'Submit a claim', text: 'Fill in a short form with your course and missing-mark details.' },
  { icon: BellRing, title: 'Track progress', text: 'Follow your claim as it moves through the review process.' },
  { icon: ShieldCheck, title: 'Get resolution', text: 'Receive updates when the relevant academic team takes action.' },
  { icon: Eye, title: 'View results', text: 'See the outcome and review the complete history of your claim.' }
];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Maseno University home">
          <span className="brand-mark"><GraduationCap size={26} strokeWidth={1.8} /></span>
          <span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Knowledge for a better tomorrow</small></span>
        </Link>
        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? <X /> : <Menu />}</button>
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'}>
          <Link to="/" onClick={() => setMenuOpen(false)}>Home</Link>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#help" onClick={() => setMenuOpen(false)}>Contact</a>
          <Link className="nav-login" to="/login">Login</Link>
          <Link className="button button-small" to="/register">Register <ArrowRight size={16} /></Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-text">
            <div className="eyebrow"><span className="eyebrow-dot" /> MASENO UNIVERSITY · ACADEMIC SERVICES</div>
            <h1>Online Student<br /><span>Missing Marks</span><br />Tracking System</h1>
            <p className="hero-lede">A smart and efficient way to report, track and resolve missing student marks at Maseno University.</p>
            <div className="hero-actions">
              <Link className="button" to="/register">Get started <ArrowRight size={18} /></Link>
              <Link className="button button-outline" to="/login">Student login <ArrowUpRight size={17} /></Link>
            </div>
            <div className="hero-footnote"><ShieldCheck size={16} /> Secure access for Maseno University students</div>
          </div>
          <div className="hero-visual">
            <div className="hero-campus-image" role="img" aria-label="Illustration of a university campus" />
            <div className="hero-campus-caption"><span className="campus-caption-mark"><GraduationCap size={22} /></span><span><strong>MASENO UNIVERSITY</strong><small>Track · Verify · Resolve</small></span></div>
            <div className="visual-stamp"><BadgeCheck size={18} /><span>TRANSPARENT<br />& TRACKABLE</span></div>
          </div>
          <a className="scroll-cue" href="#how-it-works"><span>SCROLL TO EXPLORE</span><ArrowDown size={16} /></a>
        </section>

        <section className="trust-strip" aria-label="Portal values">
          <div><span className="trust-number"><FileCheck2 size={19} /></span><span><strong>Easy reporting</strong><small>Submit claims online</small></span></div>
          <div><span className="trust-number"><BellRing size={19} /></span><span><strong>Real-time tracking</strong><small>Monitor your progress</small></span></div>
          <div><span className="trust-number"><ShieldCheck size={19} /></span><span><strong>Transparent process</strong><small>Clear claim history</small></span></div>
          <div className="trust-seal"><span className="seal-icon"><BadgeCheck size={21} /></span><span><strong>Secure & reliable</strong><small>Your data is safe</small></span></div>
        </section>

        <section className="section how-section" id="how-it-works">
          <div className="section-heading">
            <div><div className="eyebrow">HOW IT WORKS</div><h2>A simple 4-step process<br />to resolve missing marks.</h2></div>
            <p>From submitting your claim to viewing the outcome, every step is clear and trackable.</p>
          </div>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, text }, index) => (
              <article className="feature-card" key={title}>
                <div className="feature-top"><span className="feature-icon"><Icon size={20} /></span><span className="feature-index">0{index + 1}</span></div>
                <h3>{title}</h3><p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="about-band" id="about">
          <div className="about-mark"><BookOpenCheck size={30} /></div>
          <div><div className="eyebrow eyebrow-light">BUILT AROUND STUDENT SUPPORT</div><h2>Your studies deserve<br />a clear answer.</h2></div>
          <p>The Online Student Missing Marks Tracking System brings claim submission, academic review and progress updates together in one place. It supports the process — official academic records remain managed through authorized university procedures.</p>
          <Link className="text-link" to="/register">Get started <ArrowRight size={17} /></Link>
        </section>

        <section className="help-section" id="help">
          <div><div className="eyebrow">NEED A HAND?</div><h2>We’re here to help.</h2><p>Sign in to follow your claim or start a new report through the student portal.</p></div>
          <Link to="/login" className="button button-outline">Visit student portal <CircleHelp size={17} /></Link>
        </section>
      </main>
      <footer className="site-footer">
        <Link className="brand footer-brand" to="/"><span className="brand-mark"><GraduationCap size={22} /></span><span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services portal</small></span></Link>
        <span className="footer-note">Online Student Missing Marks Tracking System</span>
        <span className="footer-copy">© {new Date().getFullYear()} Maseno University</span>
      </footer>
    </div>
  );
}
