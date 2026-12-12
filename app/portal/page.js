'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import { ref, get, onValue, update } from 'firebase/database';
import { auth, db } from '@/lib/firebase';
import {
  Eye,
  EyeOff,
  FileText,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  LogOut,
  Loader2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  User,
  FolderOpen,
} from 'lucide-react';

const MSG_NO_APPLICATION =
  'No application found for this email yet. Please submit a job application first before creating or accessing your portal account.';
const MSG_NO_PASSWORD_YET =
  "We found your application, but you haven't set up a portal password yet. Please switch to 'Create Account' using the same email.";
const MSG_WRONG_PASSWORD =
  'Incorrect password for this application email. Please check your password and try again.';
const MSG_ACCOUNT_EXISTS =
  "A portal account already exists for this email. Please switch to 'Sign In' to view your dashboard.";
const MSG_TEMPORARY_ISSUE =
  "We couldn't verify your application right now. Please try again in a moment or message 24/7 Live Support.";

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

function formatCountdown(remainingMs) {
  if (remainingMs <= 0) {
    return { expired: true, text: '00h : 00m : 00s' };
  }
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return {
    expired: false,
    text: `${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s`,
  };
}

function PortalContent() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [setupBanner, setSetupBanner] = useState(false);

  // Applicant Dashboard State
  const [application, setApplication] = useState(null);
  const [appLoading, setAppLoading] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState('');
  const [personalDetailsOpen, setPersonalDetailsOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const isSetup = searchParams.get('setup') === '1';
    const queryEmail = searchParams.get('email') || '';

    if (isSetup) {
      setMode('register');
      setSetupBanner(true);
    }
    if (queryEmail) {
      setEmail(queryEmail);
    } else {
      try {
        const pending = JSON.parse(localStorage.getItem('ecuk_pending_portal_registration') || 'null');
        if (pending?.email) {
          setEmail(pending.email);
          if (isSetup) setMode('register');
        }
      } catch {
        // ignore
      }
    }
  }, [searchParams]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Tick every second for the persistent 48-hour CoS payment window
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Subscribe in real-time to the applicant's record and anchor the 48-hour window once
  useEffect(() => {
    if (!user?.email) {
      setApplication(null);
      return;
    }

    let unsubRecord = null;
    const loadApplicant = async () => {
      setAppLoading(true);
      try {
        const emailKey = user.email.trim().toLowerCase().replace(/\./g, ',');
        const idxSnap = await get(ref(db, `applicantIndex/${emailKey}`));
        const idxData = idxSnap.val();

        const attachListener = async (appId) => {
          const appRef = ref(db, `applications/${appId}`);
          const initialSnap = await get(appRef);
          if (initialSnap.exists()) {
            const val = initialSnap.val();
            if (!val.cosWindowIssuedAt) {
              const issuedAt = Date.now();
              await update(appRef, { cosWindowIssuedAt: issuedAt });
            }
          }
          unsubRecord = onValue(appRef, (snap) => {
            if (snap.exists()) {
              setApplication({ applicationId: appId, ...snap.val() });
            }
            setAppLoading(false);
          });
        };

        if (idxData?.applicationId) {
          await attachListener(idxData.applicationId);
        } else {
          const allSnap = await get(ref(db, 'applications'));
          const allVal = allSnap.val() || {};
          const matchEntry = Object.entries(allVal).find(
            ([, item]) => item.email?.toLowerCase() === user.email.toLowerCase()
          );
          if (matchEntry) {
            const [appId] = matchEntry;
            await attachListener(appId);
          } else {
            setAppLoading(false);
          }
        }
      } catch {
        setAppLoading(false);
      }
    };

    loadApplicant();
    return () => {
      if (unsubRecord) unsubRecord();
    };
  }, [user]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setAuthError(MSG_NO_APPLICATION);
      return;
    }
    if (password.length < 6) {
      setAuthError('Please choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match. Please re-enter them carefully.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const emailKey = normalizedEmail.replace(/\./g, ',');
      const idxSnap = await get(ref(db, `applicantIndex/${emailKey}`));
      if (!idxSnap.exists()) {
        setAuthSubmitting(false);
        setAuthError(MSG_NO_APPLICATION);
        return;
      }

      const idxData = idxSnap.val();
      await createUserWithEmailAndPassword(auth, normalizedEmail, password);

      await update(ref(db, `applicantIndex/${emailKey}`), {
        portalAccountCreated: true,
        portalCreatedAt: Date.now(),
      });

      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'portal_created',
            email: normalizedEmail,
            fullName: idxData?.fullName || 'Applicant',
          }),
        });
      } catch {
        // Non-blocking notification
      }

      localStorage.removeItem('ecuk_pending_portal_registration');
      setSetupBanner(false);
    } catch (err) {
      const code = err?.code || err?.message || '';
      if (code.includes('auth/email-already-in-use')) {
        setAuthError(MSG_ACCOUNT_EXISTS);
      } else {
        setAuthError(`${MSG_TEMPORARY_ISSUE} (${code || 'unknown'})`);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setAuthError(MSG_NO_APPLICATION);
      return;
    }
    if (!password) {
      setAuthError(MSG_WRONG_PASSWORD);
      return;
    }

    setAuthSubmitting(true);
    try {
      const emailKey = normalizedEmail.replace(/\./g, ',');
      const idxSnap = await get(ref(db, `applicantIndex/${emailKey}`));
      if (!idxSnap.exists()) {
        setAuthSubmitting(false);
        setAuthError(MSG_NO_APPLICATION);
        return;
      }

      await signInWithEmailAndPassword(auth, normalizedEmail, password);
    } catch (err) {
      const code = err?.code || err?.message || '';
      const emailKey = normalizedEmail.replace(/\./g, ',');
      let idxData = null;
      try {
        const snap = await get(ref(db, `applicantIndex/${emailKey}`));
        idxData = snap.val();
      } catch {
        idxData = null;
      }

      if (code.includes('auth/user-not-found')) {
        setAuthError(MSG_NO_PASSWORD_YET);
      } else if (code.includes('auth/wrong-password')) {
        setAuthError(MSG_WRONG_PASSWORD);
      } else if (code.includes('auth/invalid-credential')) {
        if (idxData && !idxData.portalAccountCreated) {
          setAuthError(MSG_NO_PASSWORD_YET);
        } else {
          setAuthError(MSG_WRONG_PASSWORD);
        }
      } else {
        setAuthError(`${MSG_TEMPORARY_ISSUE} (${code || 'unknown'})`);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="py-20 text-center text-base sm:text-lg font-semibold text-slate-700">
        Loading Applicant Portal...
      </div>
    );
  }

  // AUTH VIEW
  if (!user) {
    return (
      <div className="py-10 sm:py-14">
        <div className="max-w-xl mx-auto px-4 sm:px-6">
          {setupBanner && (
            <div className="mb-6 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1.5 shadow-sm">
              <p className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Application Submitted Successfully!</span>
              </p>
              <p className="text-sm sm:text-base text-emerald-800 leading-relaxed">
                Create your Applicant Portal password below using{' '}
                <strong className="break-all">{email}</strong> to track your status and Certificate of
                Sponsorship (CoS) fee details.
              </p>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs sm:text-sm font-bold whitespace-nowrap">
                Elderlycare UK Applicant Portal
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
                {mode === 'register' ? 'Create Your Portal Account' : 'Sign In to Your Portal'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {mode === 'register'
                  ? 'Portal registration is available after submitting a job application and must use your application email address.'
                  : 'Access your personal dashboard, application status, review updates, and CoS fee details.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-lg text-sm sm:text-base font-bold transition whitespace-nowrap ${
                  mode === 'login' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setAuthError('');
                }}
                className={`py-2.5 px-3 rounded-lg text-sm sm:text-base font-bold transition whitespace-nowrap ${
                  mode === 'register' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm sm:text-base text-red-800 font-medium space-y-2">
                <p className="leading-relaxed">{authError}</p>
                {authError === MSG_NO_APPLICATION && (
                  <Link
                    href="/apply"
                    className="inline-flex items-center gap-1.5 text-blue-800 font-bold underline whitespace-nowrap"
                  >
                    <span>Go to Job Application</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                )}
              </div>
            )}

            <form
              onSubmit={mode === 'register' ? handleRegister : handleLogin}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                  Application Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={setupBanner && Boolean(email)}
                  placeholder="Enter the email used in your application"
                  className={`w-full px-4 py-3 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    setupBanner && email ? 'bg-slate-100 font-semibold' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-sm sm:text-base font-bold text-slate-900 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3.5 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm sm:text-base font-bold shadow-sm disabled:opacity-60 transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {mode === 'register'
                    ? 'Submit Application & Open Portal Setup'
                    : 'Sign In to Dashboard'}
                </span>
              </button>
            </form>

            {mode === 'register' && !setupBanner && (
              <div className="pt-4 border-t border-slate-200 text-center">
                <p className="text-sm text-slate-600">
                  Haven&apos;t submitted a job application yet?{' '}
                  <Link href="/apply" className="text-blue-700 font-bold underline">
                    Complete Your Application First
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const shortRefId = application?.applicationId
    ? application.applicationId.slice(-8).toUpperCase()
    : '4VWO0KZJ';
  const issuedAt = application?.cosWindowIssuedAt || nowMs;
  const countdown = formatCountdown(issuedAt + FORTY_EIGHT_HOURS_MS - nowMs);

  // AUTHENTICATED APPLICANT DASHBOARD
  return (
    <div className="py-8 sm:py-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Portal Banner */}
        <div className="bg-blue-950 text-white rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-300 block">
              Verified Applicant Dashboard
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5 truncate">
              {application?.fullName || user.email}
            </h1>
            <p className="text-xs sm:text-sm text-blue-200 truncate">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>

        {appLoading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-base font-semibold text-slate-600 border border-slate-200">
            Synchronising your application records...
          </div>
        ) : !application ? (
          <div className="bg-white rounded-2xl p-8 text-center space-y-4 border border-slate-200">
            <p className="text-base sm:text-lg font-bold text-slate-900">
              No application record linked to {user.email} yet.
            </p>
            <Link
              href="/apply"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 text-white text-sm sm:text-base font-bold whitespace-nowrap"
            >
              <span>Complete Job Application</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* First Main Box: Application Status + Collapsible Details & Documents */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2 whitespace-nowrap shrink-0">
                  <Clock className="w-5 h-5 text-blue-700 shrink-0" />
                  <span>Application Status</span>
                </h2>
                <span className="text-xs sm:text-sm font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0">
                  ID: {shortRefId}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Current Stage
                </p>
                <p className="text-sm sm:text-base font-extrabold text-blue-950">
                  Application Received – Live Check Completed
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-sm font-bold text-slate-900">Additional Review</p>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  Your application is now undergoing additional review. The review process takes up to
                  48 hours. Please check your registered email address and applicant portal for
                  updates.
                </p>
              </div>

              {/* Collapsible: Submitted Personal Details */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPersonalDetailsOpen((prev) => !prev)}
                  className="w-full px-4 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-3 text-left transition"
                >
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <User className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>Submitted Personal Details</span>
                  </span>
                  {personalDetailsOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                </button>

                {personalDetailsOpen && (
                  <dl className="p-4 bg-white border-t border-slate-200 grid sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div>
                      <dt className="text-slate-500 font-semibold">Full Name (Passport)</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Email Address</dt>
                      <dd className="font-bold text-slate-900 mt-0.5 break-all">
                        {application.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Phone / WhatsApp</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Nationality / Residence</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">
                        {application.nationality}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Employment Status</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">
                        {application.employmentStatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Applied Position</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.role}</dd>
                    </div>
                  </dl>
                )}
              </div>

              {/* Collapsible: Submitted Documents */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDocumentsOpen((prev) => !prev)}
                  className="w-full px-4 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-3 text-left transition"
                >
                  <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FolderOpen className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>Submitted Documents</span>
                  </span>
                  {documentsOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-600 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-600 shrink-0" />
                  )}
                </button>

                {documentsOpen && (
                  <div className="p-4 bg-white border-t border-slate-200 space-y-2.5">
                    {application.passportUrl && (
                      <a
                        href={application.passportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>International Passport</span>
                        </span>
                        <span className="underline whitespace-nowrap">Open</span>
                      </a>
                    )}
                    {application.cvUrl && (
                      <a
                        href={application.cvUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>Curriculum Vitae (CV)</span>
                        </span>
                        <span className="underline whitespace-nowrap">Open</span>
                      </a>
                    )}
                    {application.qualificationUrl && (
                      <a
                        href={application.qualificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>Care / Nursing Certificate</span>
                        </span>
                        <span className="underline whitespace-nowrap">Open</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Compact CoS Fee Card + Persistent 48-Hour Window */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-1 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Sponsorship Compliance Requirement</span>
                  </span>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug">
                    Certificate of Sponsorship (CoS) Processing Fee
                  </h2>
                </div>
                <div className="text-right bg-blue-950 text-white px-3.5 py-2 rounded-xl shrink-0">
                  <p className="text-[11px] uppercase tracking-wider text-blue-200 font-bold whitespace-nowrap">
                    Standard Fee
                  </p>
                  <p className="text-xl sm:text-2xl font-extrabold whitespace-nowrap">£120</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-600">48-Hour Payment Window</p>
                  <p className="text-xs text-slate-500">
                    {countdown.expired ? 'Payment window has expired' : 'Time remaining'}
                  </p>
                </div>
                <span
                  className={`text-xs sm:text-sm font-mono font-extrabold px-2.5 py-1 rounded-lg whitespace-nowrap ${
                    countdown.expired
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {countdown.expired ? 'EXPIRED' : countdown.text}
                </span>
              </div>

              {countdown.expired && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                  Your 48-hour CoS payment window has expired. Please message 24/7 Live Support to
                  request a window renewal.
                </div>
              )}

              {paymentNotice && (
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-950 font-medium leading-relaxed">
                  {paymentNotice}
                </div>
              )}

              <button
                type="button"
                disabled={countdown.expired}
                onClick={() =>
                  setPaymentNotice(
                    'The Elderlycare UK Payment Gateway is currently being finalised for your region. Please message 24/7 Live Support if you need immediate payment instructions.'
                  )
                }
                className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Proceed to CoS Processing Fee (£120)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PortalPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-base">Loading portal...</div>}>
      <PortalContent />
    </Suspense>
  );
}
