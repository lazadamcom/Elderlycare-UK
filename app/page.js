'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Menu, X, ArrowRight, ShieldCheck, Clock, MapPin } from 'lucide-react';

export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = 1;
    vid.play().catch(() => {
      // Browser autoplay policy may require first tap if unmuted; user can tap video to play with audio
    });
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Header with Hamburger Menu */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/Elderlycarevid/Elderlycareuklogo.png"
              alt="Elderlycare UK"
              className="w-9 h-9 rounded-lg object-contain shrink-0"
            />
            <span className="text-lg font-extrabold tracking-tight text-blue-950 truncate">
              Elderlycare UK
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-slate-800">
            <Link href="/" className="hover:text-blue-700 transition">
              Home
            </Link>
            <Link href="/portal" className="hover:text-blue-700 transition">
              Applicant Portal
            </Link>
            <Link
              href="/apply"
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white transition"
            >
              Apply
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="md:hidden p-2 rounded-xl border border-slate-200 text-slate-900 hover:bg-slate-100"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-2 shadow-lg">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="block px-3 py-2.5 rounded-xl text-base font-bold text-slate-900 hover:bg-slate-100"
            >
              Home
            </Link>
            <Link
              href="/portal"
              onClick={() => setMenuOpen(false)}
              className="block px-3 py-2.5 rounded-xl text-base font-bold text-slate-900 hover:bg-slate-100"
            >
              Applicant Portal
            </Link>
            <Link
              href="/apply"
              onClick={() => setMenuOpen(false)}
              className="block px-3 py-2.5 rounded-xl text-base font-bold bg-blue-700 text-white text-center"
            >
              Apply
            </Link>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-extrabold">
              <ShieldCheck className="w-4 h-4" />
              <span>UK Care &amp; Nursing Sponsorship</span>
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-950 leading-tight">
              International Care &amp; Nursing Recruitment Across the United Kingdom
            </h1>
            <p className="text-base text-slate-700 leading-relaxed">
              Direct Certificate of Sponsorship (CoS) recruitment for qualified nurses, senior care
              assistants, and dementia support workers across UK residential care homes.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/apply"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition"
              >
                <span>Apply Now</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/portal"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-base font-bold transition"
              >
                <span>Applicant Portal</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 shadow-lg">
              <video
                ref={videoRef}
                src="/Elderlycarevid/elderlycarepromo.mp4"
                controls
                autoPlay
                playsInline
                className="w-full aspect-video object-cover"
              />
            </div>
          </div>
        </div>
      </main>

      {/* Homepage-Only Footer with Elderlycare UK Address */}
      <footer className="bg-blue-950 text-white border-t border-blue-900 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid sm:grid-cols-2 gap-6 text-sm">
          <div className="space-y-2">
            <p className="text-base font-extrabold">Elderlycare UK</p>
            <p className="text-blue-200 flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-blue-300" />
              <span>
                Elderlycare UK Recruitment &amp; Care Services, 42 Harley Street, Marylebone,
                London W1G 9PR, United Kingdom
              </span>
            </p>
          </div>
          <div className="sm:text-right space-y-2 text-blue-200">
            <p className="flex sm:justify-end items-center gap-1.5 font-semibold text-white">
              <Clock className="w-4 h-4 text-blue-300" />
              <span>UK Sponsor Licence &amp; Compliance Desk</span>
            </p>
            <p className="text-xs text-blue-300">
              &copy; {new Date().getFullYear()} Elderlycare UK. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
