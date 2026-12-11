'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Menu, X, Search, Briefcase, FileText, UserCheck, ShieldCheck, Home } from 'lucide-react';
import { JOBS, SITE_SEARCH_ITEMS } from '@/data/jobs';

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const router = useRouter();
  const pathname = usePathname();

  const navLinks = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Jobs & Vacancies', href: '/jobs', icon: Briefcase },
    { label: 'Apply Now', href: '/apply', icon: FileText },
    { label: 'Applicant Portal', href: '/portal', icon: UserCheck },
    { label: 'Admin Desk', href: '/admin', icon: ShieldCheck },
  ];

  const q = query.trim().toLowerCase();
  const matchedJobs = q
    ? JOBS.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.department.toLowerCase().includes(q) ||
          j.location.toLowerCase().includes(q) ||
          j.summary.toLowerCase().includes(q)
      )
    : [];

  const matchedPages = q
    ? SITE_SEARCH_ITEMS.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      )
    : [];

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchOpen(false);
    setMenuOpen(false);
    router.push(`/jobs?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-3 shrink-0"
        >
          <img
            src="/Elderlycarevid/Elderlycareuklogo.png"
            alt="Elderlycare UK Official Logo"
            className="h-12 w-auto object-contain rounded-lg"
          />
          <div>
            <span className="block text-xl sm:text-2xl font-extrabold text-blue-950 tracking-tight leading-none">
              Elderlycare UK
            </span>
            <span className="block text-xs sm:text-sm font-medium text-blue-700 mt-0.5">
              Est. 1945 · Manchester
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-2">
          {navLinks.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-4 py-2.5 rounded-xl text-base font-semibold transition ${
                  active
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-blue-50 hover:text-blue-800'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Search & Hamburger Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            aria-label="Search website and vacancies"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-800 text-base font-semibold transition"
          >
            <Search className="w-5 h-5 text-blue-700" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen((prev) => !prev);
              setSearchOpen(false);
            }}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-base font-semibold transition"
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            <span className="hidden sm:inline">Menu</span>
          </button>
        </div>
      </div>

      {/* Interactive Live Search Bar & Instant Results */}
      {searchOpen && (
        <div className="border-t border-slate-200 bg-white shadow-xl">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5">
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search nursing roles, dementia care, CoS sponsorship, portal, founder..."
                  autoFocus
                  className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition"
              >
                Search All
              </button>
            </form>

            {q && (
              <div className="mt-4 space-y-4 max-h-96 overflow-y-auto">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Matching Vacancies ({matchedJobs.length})
                  </p>
                  {matchedJobs.length === 0 ? (
                    <p className="text-base text-slate-600">No direct job title matches—try searching &ldquo;Nurse&rdquo;, &ldquo;Care&rdquo;, or &ldquo;Dementia&rdquo;.</p>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      {matchedJobs.slice(0, 4).map((job) => (
                        <Link
                          key={job.id}
                          href={`/apply?role=${encodeURIComponent(job.title)}`}
                          onClick={() => setSearchOpen(false)}
                          className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/60 transition block"
                        >
                          <p className="font-bold text-base text-blue-950">{job.title}</p>
                          <p className="text-sm text-slate-600 mt-0.5">{job.department} · {job.salary}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {matchedPages.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Website Sections & Information ({matchedPages.length})
                    </p>
                    <div className="space-y-2">
                      {matchedPages.map((item, idx) => (
                        <Link
                          key={idx}
                          href={item.href}
                          onClick={() => setSearchOpen(false)}
                          className="p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/60 transition flex items-start justify-between gap-3"
                        >
                          <div>
                            <p className="font-bold text-base text-slate-900">{item.title}</p>
                            <p className="text-sm text-slate-600">{item.description}</p>
                          </div>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 shrink-0">
                            {item.category}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Working Hamburger Menu Drawer (Mobile & Desktop) */}
      {menuOpen && (
        <div className="border-t border-slate-200 bg-white shadow-2xl">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700 px-3">
                Main Navigation
              </p>
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-base font-bold transition ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-800 hover:bg-blue-50 hover:text-blue-900'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700 px-3">
                Quick Sections
              </p>
              <Link
                href="/#dementia-broadcast"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900"
              >
                Dr. Elizabeth Smith – Dementia Awareness Broadcast
              </Link>
              <Link
                href="/#founder-memorial"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900"
              >
                In Loving Memory of Our Founder (John Gerard)
              </Link>
              <Link
                href="/#recognition-gallery"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900"
              >
                Top 100 UK Care Homes & Caregiver Gallery
              </Link>
              <Link
                href="/#official-footer"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-base font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900"
              >
                Manchester Headquarters & Official Contact
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
