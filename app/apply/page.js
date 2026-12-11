'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ref, push, set } from 'firebase/database';
import { db, formatFirebaseError } from '@/lib/firebase';
import { COUNTRIES } from '@/lib/countries';
import { JOBS } from '@/data/jobs';
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Upload,
  FileText,
  Search,
  ChevronDown,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

const STORAGE_KEY = 'ecuk_application_draft_v2';

const INITIAL_FORM = {
  role: JOBS[0].title,
  requiresCoS: 'Yes – Require Certificate of Sponsorship (Skilled Worker / Health & Care)',
  careExperience: '1 – 3 Years',
  englishProficiency: 'Yes – Ready / Certified',
  shiftPreference: 'Flexible (Day & Night)',
  fullName: '',
  email: '',
  phoneDialCode: '+44',
  phoneCountryName: 'United Kingdom',
  phoneNumber: '',
  nationality: '',
  employmentStatus: 'Currently Employed in Healthcare / Care',
  passportUrl: '',
  passportName: '',
  cvUrl: '',
  cvName: '',
  qualificationUrl: '',
  qualificationName: '',
  declarationAccepted: false,
};

function SearchableCountrySelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = COUNTRIES.filter((c) =>
    c.name.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-left text-base text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className={value ? 'text-slate-900 font-medium' : 'text-slate-400'}>
          {value || 'Select Nationality / Country of Residence'}
        </span>
        <ChevronDown className="w-5 h-5 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
          <div className="p-2.5 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Type to search country..."
              autoFocus
              className="w-full bg-transparent text-base text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-64 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="p-4 text-base text-slate-500">No country matches &ldquo;{filter}&rdquo;</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onChange(c.name);
                    setOpen(false);
                    setFilter('');
                  }}
                  className={`w-full text-left px-4 py-3 text-base hover:bg-blue-50 transition ${
                    value === c.name ? 'bg-blue-100 font-bold text-blue-950' : 'text-slate-800'
                  }`}
                >
                  {c.name}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ApplyFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [hydrated, setHydrated] = useState(false);
  const [uploadingField, setUploadingField] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedIndicator, setSavedIndicator] = useState('');

  // Restore saved draft from localStorage on load
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.form) setForm((prev) => ({ ...prev, ...parsed.form }));
        if (parsed.step && parsed.step >= 1 && parsed.step <= 4) setStep(parsed.step);
      }
    } catch {
      // ignore storage read error
    }
    const roleParam = searchParams.get('role');
    if (roleParam) {
      setForm((prev) => ({ ...prev, role: roleParam }));
    }
    setHydrated(true);
  }, [searchParams]);

  // Auto-save form progress on every change
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ step, form, updatedAt: Date.now() }));
      setSavedIndicator('Progress auto-saved');
      const t = setTimeout(() => setSavedIndicator(''), 2000);
      return () => clearTimeout(t);
    } catch {
      // ignore storage write error
    }
  }, [form, step, hydrated]);

  const updateField = (key, val) => {
    setErrorMsg('');
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleDocumentUpload = async (file, urlKey, nameKey) => {
    if (!file) return;
    setErrorMsg('');
    setUploadingField(urlKey);
    try {
      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dgj68k69x';
      const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'elderlycare_docs';
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', uploadPreset);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.secure_url) {
        throw new Error(data?.error?.message || 'Document upload failed. Please try again.');
      }
      setForm((prev) => ({
        ...prev,
        [urlKey]: data.secure_url,
        [nameKey]: file.name,
      }));
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
    } finally {
      setUploadingField('');
    }
  };

  const validateStep = (currentStep) => {
    if (currentStep === 1) {
      if (!form.role) return 'Please select the position you are applying for.';
      return '';
    }
    if (currentStep === 2) {
      if (!form.fullName.trim()) return 'Please enter your Full Name (as on Passport).';
      if (!form.email.trim() || !form.email.includes('@')) {
        return 'Please enter a valid Email Address (for Portal and Updates).';
      }
      if (!form.phoneNumber.trim()) return 'Please enter your Phone / WhatsApp Number.';
      if (!form.nationality) return 'Please select your Nationality / Country of Residence.';
      return '';
    }
    if (currentStep === 3) {
      if (!form.passportUrl) return 'Please upload your International Passport scan or PDF.';
      if (!form.cvUrl) return 'Please upload your Curriculum Vitae (CV) / Resume.';
      return '';
    }
    return '';
  };

  const goNext = () => {
    const err = validateStep(step);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg('');
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setErrorMsg('');
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async (e) => {
    e.preventDefault();
    if (!form.declarationAccepted) {
      setErrorMsg('Please confirm the declaration checkbox before submitting your application.');
      return;
    }
    setErrorMsg('');
    setSubmitting(true);

    try {
      const normalizedEmail = form.email.trim().toLowerCase();
      const emailKey = normalizedEmail.replace(/\./g, ',');
      const fullPhone = `${form.phoneDialCode} ${form.phoneNumber.trim()}`;
      const newRef = push(ref(db, 'applications'));
      const applicationId = newRef.key;

      const record = {
        applicationId,
        role: form.role,
        requiresCoS: form.requiresCoS,
        careExperience: form.careExperience,
        englishProficiency: form.englishProficiency,
        shiftPreference: form.shiftPreference,
        fullName: form.fullName.trim(),
        email: normalizedEmail,
        phone: fullPhone,
        nationality: form.nationality,
        employmentStatus: form.employmentStatus,
        passportUrl: form.passportUrl,
        passportName: form.passportName,
        cvUrl: form.cvUrl,
        cvName: form.cvName,
        qualificationUrl: form.qualificationUrl || '',
        qualificationName: form.qualificationName || '',
        status: 'Application Received – Under Initial Review',
        adminNote:
          'Your application and documents have been received by the Elderlycare UK International Recruitment Desk. Please complete your Certificate of Sponsorship (CoS) processing fee (£120) in your portal.',
        cosFeeAmount: 120,
        cosFeeStatus: 'Pending Payment (£120)',
        submittedAt: Date.now(),
      };

      await set(newRef, record);
      await set(ref(db, `applicantIndex/${emailKey}`), {
        applicationId,
        email: normalizedEmail,
        fullName: record.fullName,
        role: record.role,
        submittedAt: record.submittedAt,
      });

      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        });
      } catch {
        // Non-blocking email notification
      }

      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(
        'ecuk_pending_portal_registration',
        JSON.stringify({
          email: normalizedEmail,
          fullName: record.fullName,
          applicationId,
        })
      );

      router.push(`/portal?setup=1&email=${encodeURIComponent(normalizedEmail)}`);
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
      setSubmitting(false);
    }
  };

  const steps = [
    { num: 1, label: 'CoS & Fit' },
    { num: 2, label: 'Personal Data' },
    { num: 3, label: 'Documents' },
    { num: 4, label: 'Confirmation' },
  ];

  return (
    <div className="py-10 sm:py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Banner & Auto-save Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-950">
              International Recruitment Application
            </h1>
            <p className="text-base sm:text-lg text-slate-600 mt-1">
              Complete each stage carefully. Your entries are automatically saved as you progress.
            </p>
          </div>
          {savedIndicator && (
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold shrink-0">
              <CheckCircle2 className="w-4 h-4" />
              {savedIndicator}
            </span>
          )}
        </div>

        {/* 4-Stage Step Indicator */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {steps.map((s) => {
              const active = step === s.num;
              const completed = step > s.num;
              return (
                <div
                  key={s.num}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border transition ${
                    active
                      ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                      : completed
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-extrabold shrink-0 ${
                      active
                        ? 'bg-white text-blue-800'
                        : completed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {completed ? '✓' : s.num}
                  </span>
                  <span className="text-base font-bold">{s.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Full-Page Step Container */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-md">
          {errorMsg && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-base text-red-800 font-medium">
              {errorMsg}
            </div>
          )}

          {/* PAGE 1: CoS & Fit */}
          {step === 1 && (
            <div className="space-y-7">
              <div className="border-b border-slate-200 pb-4">
                <span className="text-sm font-bold uppercase tracking-wider text-blue-700">
                  Stage 1 of 4
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1">
                  CoS &amp; Role Suitability
                </h2>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Preferred Position
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => updateField('role', e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {JOBS.map((j) => (
                      <option key={j.id} value={j.title}>
                        {j.title} ({j.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Certificate of Sponsorship (CoS) Requirement
                  </label>
                  <select
                    value={form.requiresCoS}
                    onChange={(e) => updateField('requiresCoS', e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Yes – Require Certificate of Sponsorship (Skilled Worker / Health & Care)">
                      Yes – Require Certificate of Sponsorship (Skilled Worker / Health &amp; Care)
                    </option>
                    <option value="No – Already Hold Valid UK Right to Work">
                      No – Already Hold Valid UK Right to Work
                    </option>
                  </select>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-base font-bold text-slate-900 mb-2">
                      Relevant Care / Clinical Experience
                    </label>
                    <select
                      value={form.careExperience}
                      onChange={(e) => updateField('careExperience', e.target.value)}
                      className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Less than 1 Year">Less than 1 Year</option>
                      <option value="1 – 3 Years">1 – 3 Years</option>
                      <option value="3 – 5 Years">3 – 5 Years</option>
                      <option value="5+ Years">5+ Years</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-base font-bold text-slate-900 mb-2">
                      English Language Readiness
                    </label>
                    <select
                      value={form.englishProficiency}
                      onChange={(e) => updateField('englishProficiency', e.target.value)}
                      className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="Yes – Ready / Certified">Yes – Ready / Certified</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Degree Taught in English">Degree Taught in English</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Shift Availability
                  </label>
                  <select
                    value={form.shiftPreference}
                    onChange={(e) => updateField('shiftPreference', e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Flexible (Day & Night)">Flexible (Day &amp; Night)</option>
                    <option value="Day Shifts Preferred">Day Shifts Preferred</option>
                    <option value="Night Shifts Preferred">Night Shifts Preferred</option>
                  </select>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200 flex justify-end">
                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold transition"
                >
                  <span>Continue to Personal Data</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE 2: Personal Data (International, No Country-Biased Placeholders) */}
          {step === 2 && (
            <div className="space-y-7">
              <div className="border-b border-slate-200 pb-4">
                <span className="text-sm font-bold uppercase tracking-wider text-blue-700">
                  Stage 2 of 4
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1">
                  Personal Data
                </h2>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Full Name (as on Passport)
                  </label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="Enter your full legal name"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Email Address (for Portal and Updates)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="Enter your active email address"
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Phone / WhatsApp Number
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <select
                      aria-label="Country calling code"
                      value={`${form.phoneCountryName}|${form.phoneDialCode}`}
                      onChange={(e) => {
                        const [countryName, dial] = e.target.value.split('|');
                        updateField('phoneCountryName', countryName);
                        updateField('phoneDialCode', dial);
                      }}
                      className="sm:w-64 px-3.5 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={`${c.code}-${c.dial}`} value={`${c.name}|${c.dial}`}>
                          {c.name} ({c.dial})
                        </option>
                      ))}
                    </select>

                    <input
                      type="tel"
                      value={form.phoneNumber}
                      onChange={(e) => updateField('phoneNumber', e.target.value)}
                      placeholder="Enter phone or WhatsApp number"
                      className="flex-1 px-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Nationality / Country of Residence
                  </label>
                  <SearchableCountrySelect
                    value={form.nationality}
                    onChange={(countryName) => updateField('nationality', countryName)}
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Current Employment Status
                  </label>
                  <select
                    value={form.employmentStatus}
                    onChange={(e) => updateField('employmentStatus', e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Currently Employed in Healthcare / Care">
                      Currently Employed in Healthcare / Care
                    </option>
                    <option value="Currently Employed (Other Sector)">
                      Currently Employed (Other Sector)
                    </option>
                    <option value="Available for Immediate Relocation">
                      Available for Immediate Relocation
                    </option>
                    <option value="Recent Healthcare / Nursing Graduate">
                      Recent Healthcare / Nursing Graduate
                    </option>
                  </select>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-base font-bold transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold transition"
                >
                  <span>Continue to Documents</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE 3: Documents */}
          {step === 3 && (
            <div className="space-y-7">
              <div className="border-b border-slate-200 pb-4">
                <span className="text-sm font-bold uppercase tracking-wider text-blue-700">
                  Stage 3 of 4
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1">
                  Supporting Documents
                </h2>
                <p className="text-base sm:text-lg text-slate-700 mt-1">
                  Upload clear scans or PDFs below.
                </p>
              </div>

              <div className="space-y-6">
                {/* International Passport */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-950">
                      1. International Passport (Bio-Data Page) *
                    </span>
                    {form.passportUrl && (
                      <span className="text-sm font-bold text-emerald-700">Uploaded ✓</span>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-3 px-5 py-4 rounded-xl border-2 border-dashed border-blue-300 bg-white hover:bg-blue-50 cursor-pointer transition">
                    {uploadingField === 'passportUrl' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
                    ) : (
                      <Upload className="w-5 h-5 text-blue-700" />
                    )}
                    <span className="text-base font-semibold text-blue-900">
                      {form.passportName || 'Choose Passport Scan or PDF'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) =>
                        handleDocumentUpload(e.target.files?.[0], 'passportUrl', 'passportName')
                      }
                    />
                  </label>
                </div>

                {/* CV / Resume */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-950">
                      2. Curriculum Vitae (CV) / Resume *
                    </span>
                    {form.cvUrl && (
                      <span className="text-sm font-bold text-emerald-700">Uploaded ✓</span>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-3 px-5 py-4 rounded-xl border-2 border-dashed border-blue-300 bg-white hover:bg-blue-50 cursor-pointer transition">
                    {uploadingField === 'cvUrl' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
                    ) : (
                      <Upload className="w-5 h-5 text-blue-700" />
                    )}
                    <span className="text-base font-semibold text-blue-900">
                      {form.cvName || 'Choose CV / Resume Scan or PDF'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) =>
                        handleDocumentUpload(e.target.files?.[0], 'cvUrl', 'cvName')
                      }
                    />
                  </label>
                </div>

                {/* Nursing / Care Qualification (Optional) */}
                <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-950">
                      3. Care Certificate / Nursing Licence (Optional)
                    </span>
                    {form.qualificationUrl && (
                      <span className="text-sm font-bold text-emerald-700">Uploaded ✓</span>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-3 px-5 py-4 rounded-xl border-2 border-dashed border-slate-300 bg-white hover:bg-blue-50 cursor-pointer transition">
                    {uploadingField === 'qualificationUrl' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
                    ) : (
                      <Upload className="w-5 h-5 text-slate-600" />
                    )}
                    <span className="text-base font-semibold text-slate-800">
                      {form.qualificationName || 'Choose Certificate Scan or PDF'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="hidden"
                      onChange={(e) =>
                        handleDocumentUpload(
                          e.target.files?.[0],
                          'qualificationUrl',
                          'qualificationName'
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={goBack}
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-base font-bold transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  onClick={goNext}
                  disabled={Boolean(uploadingField)}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold disabled:opacity-50 transition"
                >
                  <span>Review &amp; Confirmation</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* PAGE 4: Confirmation & Submission */}
          {step === 4 && (
            <form onSubmit={handleFinalSubmit} className="space-y-7">
              <div className="border-b border-slate-200 pb-4">
                <span className="text-sm font-bold uppercase tracking-wider text-blue-700">
                  Stage 4 of 4
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1">
                  Confirmation &amp; Submission
                </h2>
                <p className="text-base text-slate-600 mt-1">
                  Review your summary below. After submitting, you will be directed immediately to create your Applicant Portal account using <strong>{form.email}</strong>.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 bg-slate-50 p-6 rounded-2xl border border-slate-200 text-base">
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Position Applied For</p>
                  <p className="font-bold text-slate-950">{form.role}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">CoS Sponsorship</p>
                  <p className="font-bold text-slate-950">{form.requiresCoS}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Full Name (as on Passport)</p>
                  <p className="font-bold text-slate-950">{form.fullName}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Portal &amp; Updates Email</p>
                  <p className="font-bold text-slate-950">{form.email}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Phone / WhatsApp</p>
                  <p className="font-bold text-slate-950">
                    {form.phoneDialCode} {form.phoneNumber}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Nationality / Residence</p>
                  <p className="font-bold text-slate-950">{form.nationality}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Employment Status</p>
                  <p className="font-bold text-slate-950">{form.employmentStatus}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 font-semibold">Attached Documents</p>
                  <p className="font-bold text-emerald-700 flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>
                      {[form.passportName, form.cvName, form.qualificationName]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </p>
                </div>
              </div>

              <label className="flex items-start gap-3.5 p-4 rounded-2xl border border-blue-200 bg-blue-50/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.declarationAccepted}
                  onChange={(e) => updateField('declarationAccepted', e.target.checked)}
                  className="w-5 h-5 mt-1 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span className="text-base text-slate-800 leading-relaxed">
                  I confirm that the personal details and uploaded documents provided above are accurate and belong to me, and I understand I will create my Applicant Portal account next using <strong>{form.email}</strong>.
                </span>
              </label>

              <div className="pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl border border-slate-300 text-slate-800 hover:bg-slate-50 text-base font-bold transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-lg font-bold shadow-lg disabled:opacity-60 transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Submitting Application...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5" />
                      <span>Submit Application &amp; Open Portal Setup</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-lg">Loading application...</div>}>
      <ApplyFlow />
    </Suspense>
  );
}
