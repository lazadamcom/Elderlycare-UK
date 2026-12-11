"use client";

import Link from "next/link";
import { ShieldCheck, UserCheck, LayoutDashboard, Menu, X } from "lucide-react";
import { useState } from "react";

export default function Navbar({ onOpenPortal }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#002664] flex items-center justify-center text-white shadow">
            <ShieldCheck className="w-6 h-6 text-sky-300" />
          </div>
          <div className="leading-tight">
            <span className="block font-bold text-lg tracking-tight text-[#002664]">
              Elderlycare <span className="text-[#005EB8]">UK</span>
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              Health & Care Sponsorship
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-700">
          <a href="#jobs" className="hover:text-[#005EB8] transition">
            300+ UK Jobs
          </a>
          <a href="#process" className="hover:text-[#005EB8] transition">
            CoS & Process
          </a>
          <Link
            href="/portal"
            className="flex items-center gap-1.5 text-[#002664] hover:text-[#005EB8] transition"
          >
            <UserCheck className="w-4 h-4" />
            Applicant Portal
          </Link>
          <Link
            href="/admin"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#002664] text-white hover:bg-[#005EB8] transition"
          >
            <LayoutDashboard className="w-4 h-4" />
            Admin Desk
          </Link>
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2 rounded-lg text-[#002664] hover:bg-slate-100"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-2.5 text-sm font-semibold text-slate-700">
          <a
            href="#jobs"
            onClick={() => setMobileOpen(false)}
            className="block py-2 px-3 rounded-lg hover:bg-slate-50"
          >
            300+ UK Jobs (CoS Available)
          </a>
          <a
            href="#process"
            onClick={() => setMobileOpen(false)}
            className="block py-2 px-3 rounded-lg hover:bg-slate-50"
          >
            Application & Visa Process
          </a>
          <Link
            href="/portal"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 px-3 rounded-lg bg-[#E8F1FA] text-[#002664]"
          >
            <UserCheck className="w-4 h-4" />
            Applicant Login / Portal
          </Link>
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2 py-2 px-3 rounded-lg bg-[#002664] text-white"
          >
            <LayoutDashboard className="w-4 h-4" />
            Admin Review & Live Chat Desk
          </Link>
        </div>
      )}
    </header>
  );
}
