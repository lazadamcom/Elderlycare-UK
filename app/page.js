'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Menu,
  X,
  ArrowRight,
  Award,
  Building2,
  HeartHandshake,
  Radio,
  ShieldCheck,
  Briefcase,
  MapPin,
  Clock,
} from 'lucide-react';

const CAREGIVER_PHOTOS = Array.from({ length: 18 }, (_, i) => `/Elderlycarevid/Caregiver${i + 1}.jpg`);

export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(2 * 3600 + 14 * 60 + 38);
  const videoRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = 1;
    vid.play().catch(() => {
      // Browser autoplay rules may wait for user interaction when unmuted
    });
  }, []);

  const hours = String(Math.floor(elapsedSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((elapsedSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(elapsedSeconds % 60).padStart(2, '0');
  const broadcastClock = `${hours}:${minutes}:${seconds}`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar with Hamburger Menu */}
      <header className="sticky top-0 z-30 bg-blue-950/95 backdrop-blur border-b border-blue-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2.5 font-extrabold text-base sm:text-lg tracking-tight truncate">
            <img
              src="/Elderlycarevid/Elderlycareuklogo.png"
              alt="Elderlycare UK Logo"
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <span className="truncate">Elderlycare UK</span>
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="p-2 rounded-xl border border-blue-700 bg-blue-900 hover:bg-blue-800 text-white transition"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {menuOpen && (
          <div className="bg-blue-950 border-t border-blue-800 px-4 py-4 space-y-2 shadow-xl">
            <div className="max-w-7xl mx-auto flex flex-col gap-1.5">
              <Link
                href="/"
                onClick={() => setMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-bold text-white hover:bg-blue-900 transition"
              >
                Home
              </Link>
              <Link
                href="/portal"
                onClick={() => setMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-bold text-white hover:bg-blue-900 transition"
              >
                Applicant Portal
              </Link>
              <Link
                href="/apply"
                onClick={() => setMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-500 text-white transition"
              >
                Apply
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-blue-800/80 border border-blue-500/40 text-blue-100 text-sm sm:text-base font-semibold">
              <Award className="w-5 h-5 text-amber-300" />
              <span>Recognised Among the UK&apos;s Top 100 Care Homes · Est. 1945</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Compassionate Elderly &amp; Dementia Care Across the United Kingdom
            </h1>

            <p className="text-lg sm:text-xl text-blue-100 leading-relaxed max-w-2xl">
              From our Manchester headquarters, Elderlycare UK delivers dignified residential nursing while welcoming dedicated international nurses and care practitioners with Certificate of Sponsorship support.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 pt-2">
              <Link
                href="/jobs"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-xl bg-white text-blue-950 hover:bg-blue-50 text-lg font-bold shadow-lg transition"
              >
                <Briefcase className="w-5 h-5 text-blue-700" />
                <span>Explore Open Vacancies</span>
                <ArrowRight className="w-5 h-5" />
              </Link>

              <Link
                href="/portal"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-xl bg-blue-700 hover:bg-blue-600 text-white border border-blue-400/50 text-lg font-bold transition"
              >
                <span>Applicant Portal Login</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-blue-800/80 text-base">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                <span className="font-semibold text-blue-50">Licensed UK CoS Sponsor</span>
              </div>
              <div className="flex items-center gap-3">
                <HeartHandshake className="w-6 h-6 text-amber-300 shrink-0" />
                <span className="font-semibold text-blue-50">80+ Years of Care Heritage</span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="w-6 h-6 text-blue-300 shrink-0" />
                <span className="font-semibold text-blue-50">Manchester, United Kingdom</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden shadow-2xl border-2 border-blue-400/30 bg-slate-900">
              <img
                src="/Elderlycarevid/Elderlycareukbuiiding.jpg"
                alt="Elderlycare UK Manchester Care Facility"
                className="w-full h-72 sm:h-80 object-cover"
              />
              <div className="p-5 bg-slate-900/95 flex items-center justify-between gap-4">
                <div>
                  <p className="text-base font-bold text-white">Elderlycare UK Flagship Campus</p>
                  <p className="text-sm text-blue-200">25 High Street, Manchester, M1 1AA</p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-sm font-bold">
                  CQC Accredited
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Broadcast Dementia Awareness Video Section */}
      <section id="dementia-broadcast" className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-sm font-bold uppercase tracking-wider mb-3">
                <Radio className="w-4 h-4 animate-pulse" />
                <span>Live Clinical Broadcast</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
                Dementia Care &amp; Early Clinical Support
              </h2>
            </div>
            <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white font-mono text-base sm:text-lg font-bold shadow">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
              <span>ON AIR · {broadcastClock}</span>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 shadow-2xl border border-slate-800">
                <div className="absolute top-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-2 bg-red-600/95 text-white px-3.5 py-1.5 rounded-lg text-sm font-extrabold tracking-wide shadow">
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    <span>LIVE</span>
                  </div>
                  <div className="flex items-center gap-2 bg-slate-950/85 text-white px-3.5 py-1.5 rounded-lg font-mono text-sm sm:text-base font-bold border border-white/15 shadow">
                    <Clock className="w-4 h-4 text-red-400" />
                    <span>{broadcastClock}</span>
                  </div>
                </div>

                <video
                  ref={videoRef}
                  src="/Elderlycarevid/Elderlycarehomevideo.mp4"
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full aspect-video object-cover"
                />

                <div className="bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm sm:text-base">
                  <span className="font-bold text-blue-200">
                    ELDERLYCARE UK CLINICAL STREAM · DEMENTIA AWARENESS BRIEFING
                  </span>
                  <span className="font-mono text-amber-300 font-semibold">
                    Elapsed Broadcast: {broadcastClock}
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
              <div className="inline-block px-3.5 py-1 rounded-lg bg-blue-100 text-blue-900 text-sm font-bold">
                Featured Clinical Speaker
              </div>
              <h3 className="text-2xl font-extrabold text-slate-950">
                Dr. Elizabeth Smith
              </h3>
              <p className="text-base font-semibold text-blue-800">
                Lead Geriatric &amp; Dementia Specialist, Elderlycare UK
              </p>
              <p className="text-base text-slate-700 leading-relaxed">
                In this ongoing live clinical session, Dr. Elizabeth Smith discusses compassionate dementia care, recognising early cognitive changes, creating calm residential routines, and partnering with families and care teams to preserve dignity at every stage.
              </p>
              <div className="pt-2 border-t border-slate-200 space-y-3">
                <p className="text-sm font-semibold text-slate-600">
                  Interested in joining our specialist dementia and residential teams?
                </p>
                <Link
                  href="/jobs"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition"
                >
                  <span>View Care &amp; Nursing Roles</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* In Loving Memory of Our Founder Section */}
      <section id="founder-memorial" className="py-16 bg-gradient-to-b from-slate-50 to-blue-50/50 border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden grid md:grid-cols-12">
            <div className="md:col-span-5 bg-slate-900 flex items-center justify-center">
              <img
                src="/Elderlycarevid/Founder.jpg"
                alt="John Gerard - Founder of Elderlycare UK"
                className="w-full h-full max-h-[460px] object-cover object-top"
              />
            </div>

            <div className="md:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
              <span className="inline-block w-fit px-4 py-1.5 rounded-full bg-amber-100 text-amber-900 text-sm font-bold tracking-wide">
                Heritage &amp; Legacy
              </span>

              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
                In Loving Memory of Our Founder
              </h2>

              <div className="grid sm:grid-cols-3 gap-4 py-3 px-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Name</p>
                  <p className="text-lg font-extrabold text-slate-950 mt-0.5">John Gerard</p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Role</p>
                  <p className="text-base font-bold text-blue-900 mt-0.5">Founder of Elderlycare UK</p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Founded In</p>
                  <p className="text-lg font-extrabold text-slate-950 mt-0.5">1945</p>
                </div>
              </div>

              <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                In 1945, John Gerard established Elderlycare UK in Manchester with a simple, enduring conviction: every older adult deserves warmth, clinical excellence, and genuine human companionship. What began as a single community home has grown into an internationally respected care organisation—guided every day by his spirit of kindness, integrity, and service.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Top 100 UK Care Homes & Campus Architecture */}
      <section id="recognition-gallery" className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="grid lg:grid-cols-2 gap-8 items-center">
            <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-white">
              <img
                src="/Elderlycarevid/Elderlycareuk100.jpg"
                alt="Elderlycare UK Top 100 Care Homes Recognition"
                className="w-full h-80 object-cover"
              />
            </div>

            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-100 text-blue-900 text-sm font-bold">
                <Award className="w-4 h-4" />
                <span>National Care Excellence</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
                Celebrated Among the UK&apos;s Top 100 Care Homes
              </h2>
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                Our commitment to resident wellbeing, clinical safety, and continuous staff training has earned national recognition across the United Kingdom.
              </p>
              <div className="rounded-2xl overflow-hidden border border-slate-200 shadow-md">
                <img
                  src="/Elderlycarevid/Elderlycareukbuiidingaerialview.jpg"
                  alt="Aerial view of Elderlycare UK Manchester campus"
                  className="w-full h-56 object-cover"
                />
                <div className="px-4 py-3 bg-slate-50 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Building2 className="w-4 h-4 text-blue-700" />
                  <span>Aerial View · Elderlycare UK Residential &amp; Clinical Grounds, Manchester</span>
                </div>
              </div>
            </div>
          </div>

          {/* Caregivers with Patients Photo Showcase */}
          <div>
            <div className="max-w-3xl mb-8">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
                Our Caregivers &amp; Residents in Daily Life
              </h2>
              <p className="text-base sm:text-lg text-slate-700 mt-2">
                Real moments of compassion, clinical attentiveness, and companionship across Elderlycare UK.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {CAREGIVER_PHOTOS.map((src, index) => (
                <div
                  key={src}
                  className="group rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm aspect-square"
                >
                  <img
                    src={src}
                    alt={`Elderlycare UK caregiver supporting resident ${index + 1}`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Concise Career Callout */}
      <section className="py-16 bg-blue-950 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold">
            Build Your Healthcare Career in the United Kingdom
          </h2>
          <p className="text-lg sm:text-xl text-blue-100 max-w-3xl mx-auto leading-relaxed">
            Explore current nursing, dementia specialist, and residential care opportunities with full Certificate of Sponsorship guidance for international applicants.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4 pt-2">
            <Link
              href="/jobs"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-white text-blue-950 hover:bg-blue-50 text-lg font-bold transition"
            >
              <span>Browse All Vacancies</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/portal"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-blue-800 hover:bg-blue-700 text-white border border-blue-500 text-lg font-bold transition"
            >
              <span>Applicant Portal Login</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Homepage Footer with Elderlycare UK Address */}
      <footer className="bg-slate-950 text-white border-t border-slate-800 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm">
          <div className="flex items-start gap-2.5 text-slate-200">
            <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Elderlycare UK</strong> · 25 High Street, Manchester, M1 1AA, United Kingdom
            </span>
          </div>
          <p className="text-xs text-slate-400">
            &copy; {new Date().getFullYear()} Elderlycare UK. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
