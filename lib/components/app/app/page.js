"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  MapPin,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  FileCheck2,
  UserCheck,
  Sparkles,
  Award,
} from "lucide-react";
import { ALL_JOBS } from "@/data/jobs";
import ApplicationModal from "@/components/ApplicationModal";

const CATEGORIES = ["All", "Nursing", "Elderly Care", "Medical & Clinical"];

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [cosOnly, setCosOnly] = useState(true);
  const [visibleCount, setVisibleCount] = useState(18);
  const [activeJob, setActiveJob] = useState(null);

  const filteredJobs = useMemo(() => {
    return ALL_JOBS.filter((job) => {
      const matchesCategory =
        selectedCategory === "All" || job.category === selectedCategory;
      const matchesCos = !cosOnly || job.cosAvailable;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        job.title.toLowerCase().includes(q) ||
        job.city.toLowerCase().includes(q) ||
        job.region.toLowerCase().includes(q) ||
        job.employer.toLowerCase().includes(q);
      return matchesCategory && matchesCos && matchesQuery;
    });
  }, [searchQuery, selectedCategory, cosOnly]);

  const displayedJobs = filteredJobs.slice(0, visibleCount);

  return (
    <div className="bg-[#F4F7FA]">
      {/* HERO SECTION */}
      <section className="bg-gradient-to-br from-[#002664] via-[#003b94] to-[#005EB8] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 bg-white/15 border border-white/25 rounded-full px-3.5 py-1 text-xs font-semibold text-sky-100 mb-4">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              UK Health & Care Recruitment • Certificate of Sponsorship (CoS) Available
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              UK Nursing, Elderly Care & Medical Careers —{" "}
              <span className="text-sky-200">Built for Seamless Placement</span>
            </h1>

            <p className="mt-4 text-sm sm:text-base text-sky-100 max-w-2xl leading-relaxed">
              Browse <strong>300 verified UK roles</strong> across care homes, residential elderly facilities, and clinical teams. Complete our automated application, upload required documents, track your status in the Applicant Portal, and chat with 24/7 support anytime.
            </p>

            {/* Search Bar */}
            <div className="mt-6 bg-white rounded-2xl p-2 shadow-xl flex flex-col sm:flex-row gap-2 text-slate-800">
              <div className="flex-1 flex items-center gap-2.5 px-3 py-2">
                <Search className="w-5 h-5 text-[#005EB8] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleCount(18);
                  }}
                  placeholder="Search role, nurse, care worker, London, Manchester..."
                  className="w-full text-sm bg-transparent focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("jobs");
                  el?.scrollIntoView({ behavior: "smooth" });
                }}
                className="bg-[#002664] hover:bg-[#005EB8] text-white font-semibold text-sm px-6 py-3 rounded-xl transition shrink-0"
              >
                Explore 300 Jobs
              </button>
            </div>

            {/* Quick CTA Row */}
            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs sm:text-sm">
              <Link
                href="/portal"
                className="inline-flex items-center gap-1.5 font-semibold text-white underline underline-offset-4 hover:text-sky-200"
              >
                <UserCheck className="w-4 h-4 text-emerald-300" />
                Already applied? Login to Applicant Portal
              </Link>
              <span className="text-sky-200">•</span>
              <span className="text-sky-100">24/7 Live Specialist Support Active</span>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl p-4">
              <p className="text-2xl font-extrabold text-white">300+</p>
              <p className="text-xs text-sky-200 mt-0.5">Active UK Care & Medical Roles</p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl p-4">
              <p className="text-2xl font-extrabold text-emerald-300">CoS Ready</p>
              <p className="text-xs text-sky-200 mt-0.5">Sponsorship Available on Roles</p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl p-4">
              <p className="text-2xl font-extrabold text-white">Automated</p>
              <p className="text-xs text-sky-200 mt-0.5">Guided Docs & Status Tracking</p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-xl p-4">
              <p className="text-2xl font-extrabold text-sky-200">24 / 7</p>
              <p className="text-xs text-sky-200 mt-0.5">Live Candidate Support Desk</p>
            </div>
          </div>
        </div>
      </section>

      {/* PROCESS & REQUIRED DOCUMENTS SECTION */}
      <section id="process" className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#005EB8]">
                Standardized UK Recruitment Protocol
              </span>
              <h2 className="text-2xl font-bold text-[#002664] mt-1">
                How Your Application & CoS Process Works
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md">
              Designed for clarity and speed: submit your personal profile and core documents once, then track every milestone from your Applicant Portal.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-6">
            <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200/80">
              <div className="w-9 h-9 rounded-lg bg-[#002664] text-white flex items-center justify-center font-bold text-sm mb-3">
                1
              </div>
              <h3 className="font-bold text-[#002664] text-sm sm:text-base">
                Select Role & CoS Eligibility
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Choose from Nursing, Elderly Care, or Clinical roles across the UK and confirm Certificate of Sponsorship requirements.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200/80">
              <div className="w-9 h-9 rounded-lg bg-[#005EB8] text-white flex items-center justify-center font-bold text-sm mb-3">
                2
              </div>
              <h3 className="font-bold text-[#002664] text-sm sm:text-base">
                Upload Standard Required Documents
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Provide your International Passport, CV, Police Clearance / DBS, and Care or Nursing qualifications for admin verification.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F7FA] border border-slate-200/80">
              <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-bold text-sm mb-3">
                3
              </div>
              <h3 className="font-bold text-[#002664] text-sm sm:text-base">
                Track Portal & CoS Progression
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Update your personal or employment details anytime in the Applicant Portal while our team reviews files and assists with issues.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5 text-[#002664]">
              <FileCheck2 className="w-4 h-4 text-[#005EB8]" /> Required Docs Checklist:
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Valid Passport
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Updated CV
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Police Clearance / DBS
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Qualifications / Care Certificates
            </span>
          </div>
        </div>
      </section>

      {/* 300+ JOB BOARD SECTION */}
      <section id="jobs" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-[#002664]">
              Available UK Roles ({filteredJobs.length} matching)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Showing {displayedJobs.length} of {filteredJobs.length} positions across England, Scotland, Wales & Northern Ireland.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-[#002664] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={cosOnly}
              onChange={(e) => {
                setCosOnly(e.target.checked);
                setVisibleCount(18);
              }}
              className="rounded accent-[#005EB8]"
            />
            CoS Sponsorship Available Only
          </label>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2 mb-6">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setSelectedCategory(cat);
                setVisibleCount(18);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                selectedCategory === cat
                  ? "bg-[#002664] text-white shadow-xs"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-[#005EB8]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Job Cards Grid */}
        {displayedJobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <p className="font-bold text-[#002664]">No roles matched your current filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("All");
                setCosOnly(false);
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-[#005EB8] text-white text-xs sm:text-sm font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {displayedJobs.map((job) => (
              <div
                key={job.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-[#005EB8] p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-[#E8F1FA] text-[#002664]">
                      {job.category}
                    </span>
                    {job.cosAvailable && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <Sparkles className="w-3 h-3" /> CoS Available
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-base text-[#002664] leading-snug">
                    {job.title}
                  </h3>

                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5 font-medium text-slate-700">
                      <MapPin className="w-3.5 h-3.5 text-[#005EB8]" /> {job.locationLabel}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-slate-400" /> {job.employer} • {job.shift}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-slate-400" /> {job.cqcRating} • {job.postedAgo}
                    </p>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {job.summary}
                  </p>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Compensation
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-[#002664]">
                      {job.salary}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveJob(job)}
                    className="px-4 py-2 rounded-xl bg-[#002664] hover:bg-[#005EB8] text-white text-xs sm:text-sm font-semibold transition shrink-0"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Load More Button */}
        {visibleCount < filteredJobs.length && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 24)}
              className="px-6 py-3 rounded-xl bg-white border border-slate-300 hover:border-[#002664] text-[#002664] font-bold text-sm shadow-xs transition"
            >
              Load More Roles ({filteredJobs.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer className="bg-[#002664] text-sky-100 py-8 px-4 sm:px-6 text-xs">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="font-bold text-white text-sm">Elderlycare UK</p>
            <p className="text-sky-200 mt-0.5">
              UK Nursing, Elderly Care & Medical Recruitment • 24/7 Candidate Support
            </p>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/portal" className="hover:text-white underline underline-offset-4">
              Applicant Portal
            </Link>
            <Link href="/admin" className="hover:text-white underline underline-offset-4">
              Admin Desk
            </Link>
          </div>
        </div>
      </footer>

      {/* APPLICATION MODAL */}
      <ApplicationModal job={activeJob} onClose={() => setActiveJob(null)} />
    </div>
  );
}
