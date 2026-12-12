'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ref, push, set } from 'firebase/database';
import { db } from '@/lib/firebase';
import { ChevronDown, Check, ArrowRight, ArrowLeft } from 'lucide-react';

const STAGES = [
  { id: 1, label: 'CoS & Fit' },
  { id: 2, label: 'Personal Data' },
  { id: 3, label: 'Documents' },
  { id: 4, label: 'Confirmation' },
];

const ROLE_OPTIONS = [
  'Senior Care Assistant',
  'Registered Nurse (Elderly Care)',
  'Dementia Support Worker',
  'Night Care Support Worker',
];

const ELIGIBILITY_OPTIONS = [
  'Requires Certificate of Sponsorship (CoS)',
  'UK Right to Work / Existing Sponsorship',
];

function CustomSelect({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <label className="block text-sm font-bold text-slate-900 mb-1.5">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-left text-sm font-medium text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{value}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-20 relative">
          {options.map((opt) => {
            const selected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between gap-2 transition ${
                  selected
                    ? 'bg-blue-50 text-blue-900 font-bold'
                    : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span>{opt}</span>
                {selected && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function isValidPhone(num) {
  const digits = (num || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 && /^[+\d\s()-]+$/.test(num || '');
}

function ApplyContent() {
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') || ROLE_OPTIONS[0];

  const [stage, setStage] = useState(1);
  const [role, setRole] = useState(
    ROLE_OPTIONS.includes(initialRole) ? initialRole : ROLE_OPTIONS[0]
  );
  const [cosStatus, setCosStatus] = useState(ELIGIBILITY_OPTIONS[0]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nationality, setNationality] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');

  const [passportUrl, setPassportUrl] = useState('');
  const [cvUrl, setCvUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState('');

  const handleStage2Next = () => {
    setFormError('');
    setPhoneError('');
    if (!fullName.trim() || !email.trim() || !nationality.trim()) {
      setFormError('Please complete all required personal fields.');
      return;
    }
    if (!isValidPhone(phone)) {
      setPhoneError('Please enter a valid phone number.');
      return;
    }
    setStage(3);
  };

  const handleSubmitApplication = async () => {
    setFormError('');
    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const newAppRef = push(ref(db, 'applications'));
      const applicationId = newAppRef.key;

      const record = {
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: phone.trim(),
        nationality: nationality.trim(),
        role,
        cosStatus,
        passportUrl: passportUrl.trim(),
        cvUrl: cvUrl.trim(),
        status: 'Application Received – Live Check Completed',
        cosFeeStatus: 'Pending Payment (£120)',
        createdAt: Date.now(),
      };

      await set(newAppRef, record);
      const emailKey = normalizedEmail.replace(/\./g, ',');
      await set(ref(db, `applicantIndex/${emailKey}`), {
        applicationId,
        fullName: record.fullName,
        email: normalizedEmail,
        role,
        portalAccountCreated: false,
      });

      try {
        localStorage.setItem(
          'ecuk_pending_portal_registration',
          JSON.stringify({ email: normalizedEmail, fullName: record.fullName })
        );
      } catch {
        // ignore
      }

      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'application_submitted',
            email: normalizedEmail,
            fullName: record.fullName,
            role,
            applicationId,
          }),
        });
      } catch {
        // non-blocking
      }

      setSubmittedId(applicationId);
      setStage(4);
    } catch {
      setFormError('Unable to submit application right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-6">
        {/* Stage Indicator */}
        <div className="grid grid-cols-4 gap-2 text-center">
          {STAGES.map((s) => {
            const active = stage === s.id;
            const done = stage > s.id;
            return (
              <div
                key={s.id}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold border ${
                  active
                    ? 'bg-blue-950 text-white border-blue-950'
                    : done
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {s.id}. {s.label}
              </div>
            );
          })}
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 font-semibold">
            {formError}
          </div>
        )}

        {/* STAGE 1: CoS & Fit */}
        {stage === 1 && (
          <div className="space-y-5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">CoS &amp; Fit</h2>
            <CustomSelect
              label="Position"
              value={role}
              options={ROLE_OPTIONS}
              onChange={setRole}
            />
            <CustomSelect
              label="Sponsorship Status"
              value={cosStatus}
              options={ELIGIBILITY_OPTIONS}
              onChange={setCosStatus}
            />
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 2: Personal Data */}
        {stage === 2 && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Personal Data</h2>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full legal name"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setPhoneError('');
                }}
                placeholder="+44 7700 900077"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {phoneError && (
                <p className="mt-1 text-xs font-semibold text-red-700">{phoneError}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Nationality</label>
              <input
                type="text"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                placeholder="Country of nationality"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 transition"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStage2Next}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: Documents */}
        {stage === 3 && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Documents</h2>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                Passport Link
              </label>
              <input
                type="url"
                value={passportUrl}
                onChange={(e) => setPassportUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">CV Link</label>
              <input
                type="url"
                value={cvUrl}
                onChange={(e) => setCvUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 transition"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitApplication}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold transition"
              >
                <span>{submitting ? 'Submitting...' : 'Submit'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* STAGE 4: Confirmation */}
        {stage === 4 && (
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Confirmation</h2>
            <p className="text-sm text-slate-700">
              Application submitted for <strong>{fullName || email}</strong>.
            </p>
            {submittedId && (
              <p className="text-xs font-mono text-slate-600 bg-slate-100 px-3 py-2 rounded-lg">
                Reference: {submittedId}
              </p>
            )}
            <div className="pt-2">
              <Link
                href={`/portal?setup=1&email=${encodeURIComponent(email.trim().toLowerCase())}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
              >
                <span>Open Portal</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-base">Loading...</div>}>
      <ApplyContent />
    </Suspense>
  );
}
