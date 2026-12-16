import React from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, BellRing, BookOpenCheck, CircleHelp, FileCheck2, GraduationCap, Menu, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

const features = [
  { icon: FileCheck2, title: 'Submit a claim', text: 'Report a missing CAT, examination mark, or complete unit result in a few simple steps.' },
  { icon: BellRing, title: 'Follow every update', text: 'See where your claim is in the review process and get notified when something changes.' },
  { icon: ShieldCheck, title: 'A clear review process', text: 'Claims are reviewed by the relevant teaching and academic staff with a recorded history.' }
];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Maseno University home">
          <span className="brand-mark"><GraduationCap size={26} strokeWidth={1.8} /></span>
          <span className="brand-copy"><strong>MASENO UNIVERSITY</strong><small>Student services portal</small></span>
        </Link>
        <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? <X /> : <Menu />}</button>
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'}>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          <a href="#help" onClick={() => setMenuOpen(false)}>Help</a>
          <Link className="nav-login" to="/login">Sign in</Link>
          <Link className="button button-small" to="/register">Get started <ArrowRight size={16} /></Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-text">
            <div className="eyebrow"><span className="eyebrow-dot" /> MASENO UNIVERSITY · ACADEMIC SERVICES</div>
            <h1>Every mark<br /> <span>matters.</span></h1>
            <p className="hero-lede">A simpler way to report and follow up on missing academic marks. Submit your claim online and stay informed at every step.</p>
            <div className="hero-actions">
              <Link className="button" to="/register">Submit a claim <ArrowRight size={18} /></Link>
              <Link className="button button-outline" to="/login">Student login <ArrowUpRight size={17} /></Link>
            </div>
            <div className="hero-footnote"><ShieldCheck size={16} /> Secure access for Maseno University students</div>
          </div>
          <div className="hero-visual">
            <div className="visual-orbit orbit-one" /><div className="visual-orbit orbit-two" />
            <div className="visual-caption"><span className="caption-line" /> A clear path forward</div>
            <div className="visual-card">
              <div className="visual-card-top"><span className="visual-icon"><BookOpenCheck size={21} /></span><span className="status-pill"><span /> Claim in review</span></div>
              <div className="visual-card-title">Your academic record,<br />back on track.</div>
              <div className="mini-claim"><div className="mini-avatar">MK</div><div><strong>Missing CAT 2 mark</strong><small>CSC 204 · Semester 1</small></div><ArrowUpRight className="mini-arrow" size={18} /></div>
              <div className="progress-track"><span /></div>
              <div className="progress-label"><span>Lecturer verification</span><span>Step 2 of 4</span></div>
            </div>
            <div className="visual-stamp"><BadgeCheck size={18} /><span>TRANSPARENT<br />& TRACKABLE</span></div>
          </div>
          <a className="scroll-cue" href="#how-it-works"><span>SCROLL TO EXPLORE</span><ArrowDown size={16} /></a>
        </section>

        <section className="trust-strip" aria-label="Portal values">
          <div><span className="trust-number">01</span><span>One place to submit<br />and follow your claim</span></div>
          <div><span className="trust-number">02</span><span>Updates at every<br />stage of review</span></div>
          <div><span className="trust-number">03</span><span>Academic decisions<br />with a clear history</span></div>
          <div className="trust-seal"><span className="seal-icon"><GraduationCap size={22} /></span><span>MASENO<br />UNIVERSITY</span></div>
        </section>

        <section className="section how-section" id="how-it-works">
          <div className="section-heading">
            <div><div className="eyebrow">A BETTER WAY TO FOLLOW UP</div><h2>From concern<br />to resolution.</h2></div>
            <p>Keep the process clear and connected. Your claim moves through the right academic offices, while you can check its progress whenever you need.</p>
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
          <div className="about-mark"><GraduationCap size={30} /></div>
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
