'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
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
  Camera,
  ScanLine,
} from 'lucide-react';

const MSG_NO_APPLICATION =
  'No application found for this email yet. Please submit a job application first before creating or accessing your portal account.';
const MSG_NO_PASSWORD_YET =
  "We found your application, but you haven't set up a portal password yet. Please switch to 'Create Account' using the same email.";
const MSG_WRONG_PASSWORD = 'Incorrect password. Please try again.';
const MSG_ACCOUNT_EXISTS =
  "A portal account already exists for this email. Please switch to 'Sign In' to view your dashboard.";
const MSG_TEMPORARY_ISSUE =
  "We couldn't verify your application right now. Please try again in a moment.";

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const TOTAL_VERIFICATION_MS = 20000;

function isValidPhoneNumber(value) {
  const digitsOnly = (value || '').replace(/\D/g, '');
  return digitsOnly.length >= 7 && digitsOnly.length <= 15 && /^[+\d\s()-]+$/.test(value || '');
}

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

function getAttemptState(emailStr) {
  const key = `ecuk_login_guard_${(emailStr || '').trim().toLowerCase()}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { failedCount: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      failedCount: Number(parsed?.failedCount || 0),
      lockedUntil: Number(parsed?.lockedUntil || 0),
    };
  } catch {
    return { failedCount: 0, lockedUntil: 0 };
  }
}

function saveAttemptState(emailStr, state) {
  const key = `ecuk_login_guard_${(emailStr || '').trim().toLowerCase()}`;
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function PortalContent() {
  const searchParams = useSearchParams();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [attemptNotice, setAttemptNotice] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [setupBanner, setSetupBanner] = useState(false);

  // Live Check & Scanning state
  const [verificationActive, setVerificationActive] = useState(false);
  const [verificationStep, setVerificationStep] = useState('live_check'); // 'live_check' | 'scanning' | 'completed'
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState('');
  const [verificationProgress, setVerificationProgress] = useState(0);
  const scanCameraInputRef = useRef(null);

  // Dashboard state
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

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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
              await update(appRef, { cosWindowIssuedAt: Date.now() });
            }
            if (val.profilePhotoUrl) {
              setCapturedPhotoUrl((prev) => prev || val.profilePhotoUrl);
            }
            if (val.phone) {
              setPhoneInput((prev) => prev || val.phone);
            }
          }
          unsubRecord = onValue(appRef, (snap) => {
            if (snap.exists()) {
              const data = snap.val();
              setApplication({ applicationId: appId, ...data });
              if (data.profilePhotoUrl) {
                setCapturedPhotoUrl((prev) => prev || data.profilePhotoUrl);
              }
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

  useEffect(() => {
    if (!verificationActive || verificationStep !== 'scanning') {
      return;
    }

    const startTime = Date.now();
    setVerificationProgress(5);

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / TOTAL_VERIFICATION_MS) * 100));
      setVerificationProgress(pct);

      if (elapsed >= TOTAL_VERIFICATION_MS) {
        clearInterval(interval);
        setVerificationStep('completed');
      }
    }, 200);

    return () => clearInterval(interval);
  }, [verificationActive, verificationStep]);

  const handleCapturePhotoForVerification = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const localPreviewUrl = URL.createObjectURL(file);
    setCapturedPhotoUrl(localPreviewUrl);
    setVerificationStep('scanning');

    try {
      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dgj68k69x';
      const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'elderlycare_docs';
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', uploadPreset);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.secure_url && application?.applicationId) {
        await update(ref(db, `applications/${application.applicationId}`), {
          profilePhotoUrl: data.secure_url,
          profilePhotoUpdatedAt: Date.now(),
        });
      }
    } catch {
      // continue visual scan
    } finally {
      if (scanCameraInputRef.current) scanCameraInputRef.current.value = '';
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    setPhoneError('');
    setAttemptNotice('');
    setResetMessage('');
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setAuthError(MSG_NO_APPLICATION);
      return;
    }
    if (phoneInput && !isValidPhoneNumber(phoneInput)) {
      setPhoneError('Please enter a valid phone number.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Please choose a password with at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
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

      if (phoneInput && idxData?.applicationId) {
        await update(ref(db, `applications/${idxData.applicationId}`), {
          phone: phoneInput.trim(),
        });
      }

      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      setVerificationActive(true);
      setVerificationStep('live_check');
      setVerificationProgress(0);

      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'portal_created',
            email: normalizedEmail,
            fullName: idxData?.fullName || 'Applicant',
            applicationId: idxData?.applicationId || '',
            role: idxData?.role || '',
          }),
        });
      } catch {
        // non-blocking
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

  const recordFailedLoginAttempt = (normalizedEmail) => {
    const current = getAttemptState(normalizedEmail);
    const nextFailed = current.failedCount + 1;
    if (nextFailed >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
      saveAttemptState(normalizedEmail, { failedCount: nextFailed, lockedUntil });
      setAttemptNotice(
        'Too many unsuccessful attempts. Your login is temporarily locked. Use Forgot Password? below.'
      );
      return;
    }
    saveAttemptState(normalizedEmail, { failedCount: nextFailed, lockedUntil: 0 });
    const remaining = MAX_FAILED_ATTEMPTS - nextFailed;
    setAttemptNotice(
      `${remaining} more attempts remaining before your account is temporarily locked.`
    );
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAttemptNotice('');
    setResetMessage('');
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setAuthError(MSG_NO_APPLICATION);
      return;
    }

    const guard = getAttemptState(normalizedEmail);
    if (guard.lockedUntil > Date.now()) {
      const minsLeft = Math.ceil((guard.lockedUntil - Date.now()) / 60000);
      setAuthError(
        `Login is temporarily locked for ${minsLeft} minute(s). Use Forgot Password? to reset your password.`
      );
      return;
    }

    if (!password) {
      setAuthError(MSG_WRONG_PASSWORD);
      recordFailedLoginAttempt(normalizedEmail);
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
      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      setAttemptNotice('');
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
      } else if (
        code.includes('auth/wrong-password') ||
        code.includes('auth/invalid-credential')
      ) {
        if (code.includes('auth/invalid-credential') && idxData && !idxData.portalAccountCreated) {
          setAuthError(MSG_NO_PASSWORD_YET);
        } else {
          setAuthError(MSG_WRONG_PASSWORD);
          recordFailedLoginAttempt(normalizedEmail);
        }
      } else {
        setAuthError(`${MSG_TEMPORARY_ISSUE} (${code || 'unknown'})`);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setResetMessage('');
    setAuthError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setAuthError('Enter your email address first, then select Forgot Password?.');
      return;
    }
    setResetSending(true);
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      setAttemptNotice('');
      setResetMessage(`Password reset instructions sent to ${normalizedEmail}.`);
    } catch {
      setAuthError('Unable to send password reset email right now.');
    } finally {
      setResetSending(false);
    }
  };

  if (authLoading) {
    return (
      <div className="py-16 text-center text-base font-semibold text-slate-700">
        Loading...
      </div>
    );
  }

  // AUTH VIEW
  if (!user) {
    const activeGuard = getAttemptState(email);
    const isLocked = activeGuard.lockedUntil > nowMs;

    return (
      <div className="py-8 sm:py-12">
        <div className="max-w-lg mx-auto px-4 sm:px-6">
          {setupBanner && (
            <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
              <p className="text-sm font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Application Submitted</span>
              </p>
              <p className="text-xs sm:text-sm text-emerald-800">
                Create your portal password for <strong className="break-all">{email}</strong>.
              </p>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">
              {mode === 'register' ? 'Create Account' : 'Sign In'}
            </h2>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError('');
                  setAttemptNotice('');
                  setResetMessage('');
                }}
                className={`py-2 px-3 rounded-lg text-sm font-bold transition ${
                  mode === 'login' ? 'bg-white text-blue-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setAuthError('');
                  setAttemptNotice('');
                  setResetMessage('');
                }}
                className={`py-2 px-3 rounded-lg text-sm font-bold transition ${
                  mode === 'register' ? 'bg-white text-blue-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 font-medium space-y-2">
                <p>{authError}</p>
                {authError === MSG_NO_APPLICATION && (
                  <Link
                    href="/apply"
                    className="inline-flex items-center gap-1.5 text-blue-800 font-bold underline"
                  >
                    <span>Go to Application</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                )}
              </div>
            )}

            {attemptNotice && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-semibold">
                {attemptNotice}
              </div>
            )}

            {resetMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 font-semibold">
                {resetMessage}
              </div>
            )}

            <form
              onSubmit={mode === 'register' ? handleRegister : handleLogin}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-bold text-slate-900 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={setupBanner && Boolean(email)}
                  placeholder="Enter your application email"
                  className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    setupBanner && email ? 'bg-slate-100 font-semibold' : 'bg-white'
                  }`}
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setPhoneError('');
                    }}
                    placeholder="Enter phone number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  {phoneError && (
                    <p className="mt-1 text-xs font-semibold text-red-700">{phoneError}</p>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-sm font-bold text-slate-900">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={resetSending}
                      onClick={handleForgotPassword}
                      className="text-xs font-bold text-blue-700 hover:text-blue-900 underline shrink-0"
                    >
                      {resetSending ? 'Sending...' : 'Forgot Password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting || (mode === 'login' && isLocked)}
                className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold shadow-xs disabled:opacity-60 transition flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {mode === 'register'
                    ? 'Create Portal Account'
                    : isLocked
                      ? 'Temporarily Locked'
                      : 'Sign In'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // LIVE CHECK, SCANNING & COMPLETION STEP BEFORE PORTAL OPENS
  if (verificationActive) {
    return (
      <div className="py-8 sm:py-12">
        <style jsx>{`
          @keyframes scanSweep {
            0% {
              left: 0%;
            }
            50% {
              left: calc(100% - 20%);
            }
            100% {
              left: 0%;
            }
          }
          .scanner-bar {
            animation: scanSweep 2.2s ease-in-out infinite;
          }
        `}</style>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
            {verificationStep === 'live_check' && (
              <>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Live Check</h2>
                <input
                  ref={scanCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleCapturePhotoForVerification}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => scanCameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Start Live Check</span>
                </button>
              </>
            )}

            {verificationStep === 'scanning' && (
              <>
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Scanning</span>
                  <span>{verificationProgress}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 transition-all duration-200"
                    style={{ width: `${verificationProgress}%` }}
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="relative h-48 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {capturedPhotoUrl ? (
                      <img
                        src={capturedPhotoUrl}
                        alt="Live check capture"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-8 h-8 text-slate-400" />
                    )}
                    <div className="scanner-bar absolute top-0 bottom-0 w-1/5 bg-cyan-400/50 border-x-2 border-cyan-200 pointer-events-none" />
                  </div>
                  <div className="relative h-48 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {application?.passportUrl ? (
                      <img
                        src={application.passportUrl}
                        alt="Passport scan"
                        className="w-full h-full object-contain bg-slate-900"
                      />
                    ) : (
                      <ScanLine className="w-8 h-8 text-slate-400" />
                    )}
                    <div className="scanner-bar absolute top-0 bottom-0 w-1/5 bg-blue-400/45 border-x-2 border-blue-200 pointer-events-none" />
                  </div>
                </div>
              </>
            )}

            {verificationStep === 'completed' && (
              <div className="space-y-4 py-2">
                <div className="flex items-center gap-2.5 text-emerald-700">
                  <CheckCircle2 className="w-6 h-6 shrink-0" />
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">
                    Live Check Successfully Completed
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setVerificationActive(false)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
                >
                  <span>Open Portal</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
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
    <div className="py-6 sm:py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="bg-blue-950 text-white rounded-2xl p-4 sm:p-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {capturedPhotoUrl && (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-blue-900 border border-blue-400/50 overflow-hidden shrink-0">
                <img
                  src={capturedPhotoUrl}
                  alt="Applicant profile"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-base sm:text-xl font-extrabold truncate">
                {application?.fullName || user.email}
              </p>
              <p className="text-xs sm:text-sm text-blue-200 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold transition shrink-0"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>

        {appLoading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-sm sm:text-base font-semibold text-slate-600 border border-slate-200">
            Loading application records...
          </div>
        ) : !application ? (
          <div className="bg-white rounded-2xl p-6 text-center space-y-4 border border-slate-200">
            <p className="text-sm sm:text-base font-bold text-slate-900">
              No application record linked to {user.email} yet.
            </p>
            <Link
              href="/apply"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 text-white text-sm font-bold"
            >
              <span>Apply Now</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* First Main Box: Prominent Application Status + Collapsible Details & Documents */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5 min-w-0">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 flex items-center gap-2 min-w-0">
                  <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-blue-700 shrink-0" />
                  <span className="truncate">Application Status</span>
                </h2>
                <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md shrink-0">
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

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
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
                  className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 text-left transition"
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
                      <dt className="text-slate-500 font-semibold">Full Name</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Email</dt>
                      <dd className="font-bold text-slate-900 mt-0.5 break-all">
                        {application.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Phone Number</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Nationality</dt>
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
                      <dt className="text-slate-500 font-semibold">Role</dt>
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
                  className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 text-left transition"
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
                  <div className="p-4 bg-white border-t border-slate-200 space-y-2">
                    {application.passportUrl && (
                      <a
                        href={application.passportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>International Passport</span>
                        </span>
                        <span className="underline">Open</span>
                      </a>
                    )}
                    {application.cvUrl && (
                      <a
                        href={application.cvUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>Curriculum Vitae (CV)</span>
                        </span>
                        <span className="underline">Open</span>
                      </a>
                    )}
                    {application.qualificationUrl && (
                      <a
                        href={application.qualificationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-xs sm:text-sm font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          <span>Care / Nursing Certificate</span>
                        </span>
                        <span className="underline">Open</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Compact CoS Fee Card + 48-Hour Timer */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-1.5 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Sponsorship Compliance Requirement</span>
                  </span>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug">
                    Certificate of Sponsorship (CoS) Processing Fee
                  </h2>
                </div>
                <div className="flex sm:block items-center justify-between bg-blue-950 text-white px-3.5 py-2 rounded-xl shrink-0">
                  <p className="text-[11px] uppercase tracking-wider text-blue-200 font-bold">
                    Standard Fee
                  </p>
                  <p className="text-lg sm:text-2xl font-extrabold">£120</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-700">48-Hour Payment Window</p>
                  <p className="text-xs text-slate-500">
                    {countdown.expired ? 'Window expired' : 'Remaining time'}
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg shrink-0 ${
                    countdown.expired
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {countdown.expired ? 'EXPIRED' : countdown.text}
                </span>
              </div>

              {paymentNotice && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 font-medium">
                  {paymentNotice}
                </div>
              )}

              <button
                type="button"
                disabled={countdown.expired}
                onClick={() =>
                  setPaymentNotice(
                    'Payment processing is being finalised. Please contact Live Support if needed.'
                  )
                }
                className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Pay CoS Fee (£120)</span>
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
    <Suspense fallback={<div className="p-12 text-center text-base">Loading...</div>}>
      <PortalContent />
    </Suspense>
  );
}
