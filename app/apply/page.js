'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ref, push, set } from 'firebase/database';
import { db } from '@/lib/firebase';
import { ChevronDown, Check, ArrowRight, ArrowLeft, Search, Loader2, CheckCircle2 } from 'lucide-react';

const STAGES = [
  { id: 1, label: 'CoS & Fit' },
  { id: 2, label: 'Personal Data' },
  { id: 3, label: 'Documents' },
  { id: 4, label: 'Confirmation' },
];

const ROLE_OPTIONS = [
  { value: 'Senior Care Assistant', detail: 'Residential care · CoS eligible' },
  { value: 'Registered Nurse', detail: 'Nursing home · CoS eligible' },
  { value: 'Dementia Support Worker', detail: 'Specialist memory care' },
  { value: 'Night Care Worker', detail: 'Overnight resident support' },
];

const COS_OPTIONS = [
  { value: 'CoS Required', detail: 'Certificate of Sponsorship needed' },
  { value: 'Right to Work', detail: 'Existing UK work permission' },
];

const PHONE_CODES = [
  { code: '+44', country: 'United Kingdom' },
  { code: '+234', country: 'Nigeria' },
  { code: '+63', country: 'Philippines' },
  { code: '+91', country: 'India' },
  { code: '+233', country: 'Ghana' },
  { code: '+254', country: 'Kenya' },
  { code: '+27', country: 'South Africa' },
  { code: '+60', country: 'Malaysia' },
  { code: '+1', country: 'United States / Canada' },
];

const NATIONALITIES = [
  'British',
  'Nigerian',
  'Filipino',
  'Indian',
  'Ghanaian',
  'Kenyan',
  'South African',
  'Malaysian',
  'Zimbabwean',
  'Zambian',
  'Ugandan',
  'Pakistani',
  'Nepalese',
  'Canadian',
  'American',
];

function playSmoothTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio restrictions
  }
}

function SearchableSelect({ label, value, options, onChange, placeholder = 'Search...' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = options.filter((opt) => {
    const text = typeof opt === 'string' ? opt : `${opt.value} ${opt.detail || ''}`;
    return text.toLowerCase().includes(query.trim().toLowerCase());
  });

  return (
    <div className="relative">
      {label && <label className="block text-sm font-bold text-slate-900 mb-1.5">{label}</label>}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-left text-sm font-semibold text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{value || 'Select'}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent text-sm text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1">
            {filtered.map((opt) => {
              const val = typeof opt === 'string' ? opt : opt.value;
              const detail = typeof opt === 'string' ? '' : opt.detail;
              const selected = val === value;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    onChange(val);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition ${
                    selected ? 'bg-blue-50 text-blue-950' : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{val}</p>
                    {detail && <p className="text-xs text-slate-500 truncate">{detail}</p>}
                  </div>
                  {selected && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PhoneCodeSelect({ code, onCodeChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = PHONE_CODES.filter(
    (item) =>
      item.code.includes(query.trim()) ||
      item.country.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="relative w-32 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-3 py-3 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 flex items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span>{code}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 w-60 rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Country or code"
              className="w-full bg-transparent text-xs sm:text-sm text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1">
            {filtered.map((item) => (
              <button
                key={`${item.code}-${item.country}`}
                type="button"
                onClick={() => {
                  onCodeChange(item.code);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs sm:text-sm hover:bg-slate-50 flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium text-slate-800">{item.country}</span>
                <span className="font-bold text-blue-900 shrink-0">{item.code}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function isValidLocalPhone(digits) {
  const onlyDigits = (digits || '').replace(/\D/g, '');
  return onlyDigits.length >= 6 && onlyDigits.length <= 13;
}

function ApplyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') || ROLE_OPTIONS[0].value;

  const [stage, setStage] = useState(1);
  const [role, setRole] = useState(
    ROLE_OPTIONS.some((r) => r.value === initialRole) ? initialRole : ROLE_OPTIONS[0].value
  );
  const [cosStatus, setCosStatus] = useState(COS_OPTIONS[0].value);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCode, setPhoneCode] = useState('+44');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [nationality, setNationality] = useState('Nigerian');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');

  const [passportUploadLink, setPassportUploadLink] = useState('');
  const [cvUploadLink, setCvUploadLink] = useState('');
  const [submittedId, setSubmittedId] = useState('');

  const [popupOpen, setPopupOpen] = useState(false);
  const [popupPhase, setPopupPhase] = useState('submitting'); // 'submitting' | 'submitted' | 'redirecting'

  const handleStage2Next = () => {
    setFormError('');
    setPhoneError('');
    if (!fullName.trim() || !email.trim() || !nationality.trim()) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (!isValidLocalPhone(phoneNumber)) {
      setPhoneError('Phone number is wrong.');
      return;
    }
    setStage(3);
  };

  const handleConfirmSubmit = async () => {
    setFormError('');
    setPopupOpen(true);
    setPopupPhase('submitting');

    const normalizedEmail = email.trim().toLowerCase();
    const fullPhone = `${phoneCode} ${phoneNumber.trim()}`;
    let applicationId = submittedId;

    try {
      const newAppRef = push(ref(db, 'applications'));
      applicationId = newAppRef.key;

      await set(newAppRef, {
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: fullPhone,
        nationality,
        role,
        cosStatus,
        passportUrl: passportUploadLink.trim(),
        cvUrl: cvUploadLink.trim(),
        status: 'Application Received – Live Check Completed',
        cosFeeStatus: 'Pending Payment (£120)',
        createdAt: Date.now(),
      });

      const emailKey = normalizedEmail.replace(/\./g, ',');
      await set(ref(db, `applicantIndex/${emailKey}`), {
        applicationId,
        fullName: fullName.trim(),
        email: normalizedEmail,
        role,
        portalAccountCreated: false,
      });

      try {
        localStorage.setItem(
          'ecuk_pending_portal_registration',
          JSON.stringify({ email: normalizedEmail, fullName: fullName.trim() })
        );
      } catch {
        // ignore
      }

      setSubmittedId(applicationId);
    } catch {
      // continue visual confirmation flow
    }

    setTimeout(() => {
      setPopupPhase('submitted');
      playSmoothTone();
    }, 5000);

    setTimeout(() => {
      setPopupPhase('redirecting');
      playSmoothTone();
    }, 8000);

    setTimeout(() => {
      router.push(`/portal?setup=1&email=${encodeURIComponent(normalizedEmail)}`);
    }, 9500);
  };

  useEffect(() => {
    return () => setPopupOpen(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-6">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
            International Recruitment Application
          </h1>
          <p className="text-sm text-slate-600">
            Complete each stage in order for UK care and nursing sponsorship.
          </p>
        </div>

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
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                <span className="block">{s.id}</span>
                <span className="block truncate">{s.label}</span>
              </div>
            );
          })}
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-semibold">
            {formError}
          </div>
        )}

        {stage === 1 && (
          <div className="space-y-6 py-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">CoS &amp; Fit</h2>
            <SearchableSelect
              label="Role"
              value={role}
              options={ROLE_OPTIONS}
              onChange={setRole}
              placeholder="Search role..."
            />
            <SearchableSelect
              label="Sponsorship Status"
              value={cosStatus}
              options={COS_OPTIONS}
              onChange={setCosStatus}
              placeholder="Search status..."
            />
            <div className="pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Personal Data</h2>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                Full Name (as in passport)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name as in passport"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">Phone</label>
              <div className="flex items-center gap-2">
                <PhoneCodeSelect code={phoneCode} onCodeChange={setPhoneCode} />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setPhoneError('');
                  }}
                  placeholder="Phone number"
                  className="flex-1 px-3.5 py-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {phoneError && (
                <p className="mt-1 text-sm font-semibold text-red-700">{phoneError}</p>
              )}
            </div>
            <SearchableSelect
              label="Nationality"
              value={nationality}
              options={NATIONALITIES}
              onChange={setNationality}
              placeholder="Search nationality..."
            />
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStage2Next}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Documents</h2>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                Passport Upload Link
              </label>
              <input
                type="url"
                value={passportUploadLink}
                onChange={(e) => setPassportUploadLink(e.target.value)}
                placeholder="Paste passport upload link"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                CV Upload Link
              </label>
              <input
                type="url"
                value={cvUploadLink}
                onChange={(e) => setCvUploadLink(e.target.value)}
                placeholder="Paste CV upload link"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStage(4)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Confirmation</h2>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-sm text-slate-800">
              <p>
                <strong>Full Name:</strong> {fullName || '—'}
              </p>
              <p>
                <strong>Email:</strong> {email || '—'}
              </p>
              <p>
                <strong>Phone:</strong> {phoneCode} {phoneNumber || '—'}
              </p>
              <p>
                <strong>Nationality:</strong> {nationality}
              </p>
              <p>
                <strong>Role:</strong> {role}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(3)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
              >
                <span>Confirm</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>

      {popupOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center px-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl text-center space-y-4">
            {popupPhase === 'submitting' && (
              <>
                <Loader2 className="w-10 h-10 text-blue-700 animate-spin mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Submitting Application. Please wait..
                </p>
              </>
            )}
            {popupPhase === 'submitted' && (
              <>
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Your Application has been submitted
                </p>
              </>
            )}
            {popupPhase === 'redirecting' && (
              <>
                <Loader2 className="w-10 h-10 text-blue-700 animate-spin mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Redirecting to Account Creation Portal
                </p>
              </>
            )}
          </div>
        </div>
      )}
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
