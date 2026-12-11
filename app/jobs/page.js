'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { JOBS } from '@/data/jobs';
import { Search, MapPin, Briefcase, CheckCircle2, ArrowRight, ShieldCheck } from 'lucide-react';

function JobsContent() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('All');

  useEffect(() => {
    const initialQ = searchParams.get('q');
    if (initialQ) setSearch(initialQ);
  }, [searchParams]);

  const departments = ['All', ...Array.from(new Set(JOBS.map((j) => j.department)))];

  const filteredJobs = JOBS.filter((job) => {
    const matchesDept = department === 'All' || job.department === department;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      job.title.toLowerCase().includes(q) ||
      job.department.toLowerCase().includes(q) ||
      job.location.toLowerCase().includes(q) ||
      job.summary.toLowerCase().includes(q) ||
      job.requirements.some((r) => r.toLowerCase().includes(q));
    return matchesDept && matchesQuery;
  });

  return (
    <div className="py-12 sm:py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-950 to-blue-800 text-white rounded-3xl p-8 sm:p-12 shadow-xl">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-700/80 border border-blue-400/40 text-sm font-bold">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <span>Continuous International &amp; UK Recruitment · CoS Sponsorship</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
              Care &amp; Nursing Opportunities at Elderlycare UK
            </h1>
            <p className="text-lg sm:text-xl text-blue-100 leading-relaxed">
              We welcome qualified nurses, dementia specialists, and compassionate care practitioners year-round across our Manchester residential and clinical suites.
            </p>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by job title, nursing specialty, skill, or location..."
              className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => setDepartment(dept)}
                className={`px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                  department === dept
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                }`}
              >
                {dept}
              </button>
            ))}
          </div>
        </div>

        {/* Vacancy Cards */}
        {filteredJobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-xl font-bold text-slate-900">No matching vacancies found</p>
            <p className="text-base text-slate-600">
              Try clearing your search filter or selecting &ldquo;All&rdquo; departments to view open pathways.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDepartment('All');
              }}
              className="px-6 py-3 rounded-xl bg-blue-700 text-white text-base font-bold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {filteredJobs.map((job) => (
              <article
                key={job.id}
                className="bg-white rounded-2xl border border-slate-200 p-7 shadow-sm hover:shadow-md hover:border-blue-300 transition flex flex-col justify-between space-y-6"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3.5 py-1 rounded-full bg-blue-100 text-blue-900 text-sm font-bold">
                      {job.department}
                    </span>
                    <span className="text-sm font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                      Open for Applications
                    </span>
                  </div>

                  <h2 className="text-2xl font-extrabold text-slate-950">{job.title}</h2>

                  <div className="flex flex-wrap gap-4 text-base text-slate-700 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-blue-700" />
                      {job.location}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-blue-700" />
                      {job.salary}
                    </span>
                  </div>

                  <p className="text-base text-slate-700 leading-relaxed">{job.summary}</p>

                  <ul className="space-y-2 pt-1">
                    {job.requirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-base text-slate-700">
                        <CheckCircle2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-slate-500">Ref: {job.id}</span>
                  <Link
                    href={`/apply?role=${encodeURIComponent(job.title)}`}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition"
                  >
                    <span>Apply Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-lg">Loading vacancies...</div>}>
      <JobsContent />
    </Suspense>
  );
}
