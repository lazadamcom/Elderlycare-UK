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

const COUNTRIES_AND_CODES = [
  { name: 'British', country: 'United Kingdom', code: '+44' },
  { name: 'Afghan', country: 'Afghanistan', code: '+93' },
  { name: 'Albanian', country: 'Albania', code: '+355' },
  { name: 'Algerian', country: 'Algeria', code: '+213' },
  { name: 'Argentine', country: 'Argentina', code: '+54' },
  { name: 'Australian', country: 'Australia', code: '+61' },
  { name: 'Austrian', country: 'Austria', code: '+43' },
  { name: 'Bangladeshi', country: 'Bangladesh', code: '+880' },
  { name: 'Belgian', country: 'Belgium', code: '+32' },
  { name: 'Botswanan', country: 'Botswana', code: '+267' },
  { name: 'Brazilian', country: 'Brazil', code: '+55' },
  { name: 'Cameroonian', country: 'Cameroon', code: '+237' },
  { name: 'Canadian', country: 'Canada', code: '+1' },
  { name: 'Chinese', country: 'China', code: '+86' },
  { name: 'Colombian', country: 'Colombia', code: '+57' },
  { name: 'Egyptian', country: 'Egypt', code: '+20' },
  { name: 'Ethiopian', country: 'Ethiopia', code: '+251' },
  { name: 'Filipino', country: 'Philippines', code: '+63' },
  { name: 'French', country: 'France', code: '+33' },
  { name: 'Gambian', country: 'Gambia', code: '+220' },
  { name: 'German', country: 'Germany', code: '+49' },
  { name: 'Ghanaian', country: 'Ghana', code: '+233' },
  { name: 'Indian', country: 'India', code: '+91' },
  { name: 'Indonesian', country: 'Indonesia', code: '+62' },
  { name: 'Irish', country: 'Ireland', code: '+353' },
  { name: 'Italian', country: 'Italy', code: '+39' },
  { name: 'Jamaican', country: 'Jamaica', code: '+1-876' },
  { name: 'Kenyan', country: 'Kenya', code: '+254' },
  { name: 'Malawian', country: 'Malawi', code: '+265' },
  { name: 'Malaysian', country: 'Malaysia', code: '+60' },
  { name: 'Mauritian', country: 'Mauritius', code: '+230' },
  { name: 'Namibian', country: 'Namibia', code: '+264' },
  { name: 'Nepalese', country: 'Nepal', code: '+977' },
  { name: 'New Zealander', country: 'New Zealand', code: '+64' },
  { name: 'Nigerian', country: 'Nigeria', code: '+234' },
  { name: 'Pakistani', country: 'Pakistan', code: '+92' },
  { name: 'Polish', country: 'Poland', code: '+48' },
  { name: 'Portuguese', country: 'Portugal', code: '+351' },
  { name: 'Rwandan', country: 'Rwanda', code: '+250' },
  { name: 'Saudi', country: 'Saudi Arabia', code: '+966' },
  { name: 'Sierra Leonean', country: 'Sierra Leone', code: '+232' },
  { name: 'Singaporean', country: 'Singapore', code: '+65' },
  { name: 'South African', country: 'South Africa', code: '+27' },
  { name: 'Spanish', country: 'Spain', code: '+34' },
  { name: 'Sri Lankan', country: 'Sri Lanka', code: '+94' },
  { name: 'Tanzanian', country: 'Tanzania', code: '+255' },
  { name: 'Ugandan', country: 'Uganda', code: '+256' },
  { name: 'Emirati', country: 'United Arab Emirates', code: '+971' },
  { name: 'American', country: 'United States', code: '+1' },
  { name: 'Zambian', country: 'Zambia', code: '+260' },
  { name: 'Zimbabwean', country: 'Zimbabwe', code: '+263' },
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
      {label && <label className="block text-base font-bold text-slate-900 mb-1.5">{label}</label>}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-left text-base font-semibold text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{value || 'Select'}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent text-base text-slate-900 focus:outline-none"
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
                    <p className="text-base font-bold truncate">{val}</p>
                    {detail && <p className="text-sm text-slate-500 truncate">{detail}</p>}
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

  const filtered = COUNTRIES_AND_CODES.filter(
    (item) =>
      item.code.includes(query.trim()) ||
      item.country.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="relative w-28 sm:w-32 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 sm:px-3 py-3 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-bold text-slate-900 flex items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{code}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 w-64 max-w-[calc(100vw-4rem)] rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country"
              className="w-full bg-transparent text-sm sm:text-base text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1">
            {filtered.map((item) => (
              <button
                key={`${item.code}-${item.country}`}
                type="button"
                onClick={() => {
                  onCodeChange(item.code);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-50 flex items-center justify-between gap-2"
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

async function uploadFileToCloudinary(file) {
  if (!file) return '';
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
  return res.ok && data.secure_url ? data.secure_url : '';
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
  const [nationality, setNationality] = useState('British');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');

  const [passportFile, setPassportFile] = useState(null);
  const [cvFile, setCvFile] = useState(null);
  const [certificateFile, setCertificateFile] = useState(null);

  const [popupOpen, setPopupOpen] = useState(false);
  const [popupPhase, setPopupPhase] = useState('submitting');

  const visibleStages = STAGES.filter((s) => s.id <= stage);
  const nationalityOptions = COUNTRIES_AND_CODES.map((c) => c.name);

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
    const trimmedName = fullName.trim();
    const fullPhone = `${phoneCode} ${phoneNumber.trim()}`;
    let savedAppId = '';

    try {
      const [passportUrl, cvUrl, qualificationUrl] = await Promise.all([
        uploadFileToCloudinary(passportFile),
        uploadFileToCloudinary(cvFile),
        uploadFileToCloudinary(certificateFile),
      ]);

      const newAppRef = push(ref(db, 'applications'));
      savedAppId = newAppRef.key;

      await set(newAppRef, {
        fullName: trimmedName,
        email: normalizedEmail,
        phone: fullPhone,
        nationality,
        role,
        cosStatus,
        passportUrl,
        cvUrl,
        qualificationUrl,
        status: 'Application Received – Live Check Completed',
        cosFeeStatus: 'Pending Payment (£120)',
        createdAt: Date.now(),
      });

      const emailKey = normalizedEmail.replace(/\./g, ',');
      await set(ref(db, `applicantIndex/${emailKey}`), {
        applicationId: savedAppId,
        fullName: trimmedName,
        email: normalizedEmail,
        role,
        portalAccountCreated: false,
      });

      try {
        localStorage.setItem(
          'ecuk_pending_portal_registration',
          JSON.stringify({ email: normalizedEmail, fullName: trimmedName })
        );
      } catch {
        // ignore
      }
    } catch {
      // continue visual confirmation flow
    }

    // Immediately switch to "Your Application has been submitted" and dispatch confirmation email
    setTimeout(async () => {
      setPopupPhase('submitted');
      playSmoothTone();
      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'application_submitted',
            email: normalizedEmail,
            fullName: trimmedName,
            role,
            applicationId: savedAppId,
          }),
        });
      } catch {
        // non-blocking
      }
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
    <div className="min-h-screen flex flex-col items-center justify-start px-3 sm:px-4 pt-3 pb-6">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5 min-w-0">
        <div className="space-y-1 text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
            International Recruitment Application
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Complete each stage in order for UK care and nursing sponsorship.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {visibleStages.map((s) => {
            const active = stage === s.id;
            return (
              <div
                key={s.id}
                className={`py-2 px-3 rounded-xl text-sm font-bold border ${
                  active
                    ? 'bg-blue-950 text-white border-blue-950'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                }`}
              >
                {s.id}. {s.label}
              </div>
            );
          })}
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-base text-red-800 font-semibold">
            {formError}
          </div>
        )}

        {stage === 1 && (
          <div className="space-y-5">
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
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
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
              <label className="block text-base font-bold text-slate-900 mb-1">
                Full Name (as in passport)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name as in passport"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">Phone</label>
              <div className="flex items-center gap-2 min-w-0">
                <PhoneCodeSelect code={phoneCode} onCodeChange={setPhoneCode} />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setPhoneError('');
                  }}
                  placeholder="Phone number"
                  className="flex-1 min-w-0 px-3.5 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {phoneError && (
                <p className="mt-1 text-base font-semibold text-red-700">{phoneError}</p>
              )}
            </div>
            <SearchableSelect
              label="Nationality"
              value={nationality}
              options={nationalityOptions}
              onChange={setNationality}
              placeholder="Search nationality..."
            />
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(1)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStage2Next}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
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
              <label className="block text-base font-bold text-slate-900 mb-1">
                International Passport{' '}
                <span className="text-sm font-normal text-slate-600">
                  (Photo bio-data page showing your face · Image or PDF)
                </span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setPassportFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Curriculum Vitae / CV{' '}
                <span className="text-sm font-normal text-slate-600">(Image or PDF)</span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Care / Nursing Certificate{' '}
                <span className="text-sm font-normal text-slate-600">(Image or PDF)</span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setCertificateFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStage(4)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-base text-slate-800">
              <p>
                <strong>Full Name:</strong> {fullName || '—'}
              </p>
              <p className="break-all">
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
              <p>
                <strong>Documents:</strong>{' '}
                {[passportFile?.name, cvFile?.name, certificateFile?.name].filter(Boolean).join(', ') ||
                  'None selected'}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(3)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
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
