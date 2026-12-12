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
  "We couldn't verify your application right now. Please try again in a moment or message 24/7 Live Support.";

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const TOTAL_VERIFICATION_MS = 20000;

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
    // ignore storage errors
  }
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
  const [attemptNotice, setAttemptNotice] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [setupBanner, setSetupBanner] = useState(false);

  // Post-registration 20-second verification presentation state
  const [verificationPendingAfterRegister, setVerificationPendingAfterRegister] = useState(false);
  const [verificationPhase, setVerificationPhase] = useState('capture'); // 'capture' | 'scanning' | 'complete'
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState('');
  const [verificationProgress, setVerificationProgress] = useState(0);
  const [verificationNotice, setVerificationNotice] = useState('');
  const scanCameraInputRef = useRef(null);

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
            if (val.profilePhotoUrl && !capturedPhotoUrl) {
              setCapturedPhotoUrl(val.profilePhotoUrl);
            }
          }
          unsubRecord = onValue(appRef, (snap) => {
            if (snap.exists()) {
              const data = snap.val();
              setApplication({ applicationId: appId, ...data });
              if (data.profilePhotoUrl && !capturedPhotoUrl) {
                setCapturedPhotoUrl(data.profilePhotoUrl);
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
  }, [user, capturedPhotoUrl]);

  // Run ~20-second visual scan presentation once live capture is taken after registration
  useEffect(() => {
    if (!verificationPendingAfterRegister || verificationPhase !== 'scanning') {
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
        setVerificationPhase('complete');
        setVerificationPendingAfterRegister(false);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [verificationPendingAfterRegister, verificationPhase]);

  const handleCapturePhotoForVerification = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setVerificationNotice('');
    const localPreviewUrl = URL.createObjectURL(file);
    setCapturedPhotoUrl(localPreviewUrl);
    setVerificationPhase('scanning');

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
      setVerificationNotice(
        'Visual scan preview continuing locally; upload will retry if needed.'
      );
    } finally {
      if (scanCameraInputRef.current) scanCameraInputRef.current.value = '';
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAttemptNotice('');
    setResetMessage('');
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

      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      setVerificationPendingAfterRegister(true);
      setVerificationPhase('capture');
      setVerificationProgress(0);
      setVerificationNotice('');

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

  const recordFailedLoginAttempt = (normalizedEmail) => {
    const current = getAttemptState(normalizedEmail);
    const nextFailed = current.failedCount + 1;
    if (nextFailed >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
      saveAttemptState(normalizedEmail, { failedCount: nextFailed, lockedUntil });
      setAttemptNotice(
        'Too many unsuccessful attempts. Your login is temporarily locked for 15 minutes. Use Forgot Password? below or try again later.'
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
        `Login is temporarily locked for ${minsLeft} minute(s) due to repeated incorrect attempts. You can reset your password using Forgot Password?.`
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
      setAuthError('Please enter your application email address first, then click Forgot Password?.');
      return;
    }
    setResetSending(true);
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      setAttemptNotice('');
      setResetMessage(
        `Password reset instructions have been sent to ${normalizedEmail}. Check your inbox or spam folder.`
      );
    } catch {
      setAuthError(
        'Could not send a password reset email right now. Please check the email address or try again shortly.'
      );
    } finally {
      setResetSending(false);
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
    const activeGuard = getAttemptState(email);
    const isLocked = activeGuard.lockedUntil > nowMs;

    return (
      <div className="py-10 sm:py-14">
        <style jsx>{`
          @keyframes scanHorizontal {
            0% {
              transform: translateX(-100%);
            }
            50% {
              transform: translateX(100%);
            }
            100% {
              transform: translateX(-100%);
            }
          }
          .scan-sweep {
            animation: scanHorizontal 2.4s ease-in-out infinite;
          }
        `}</style>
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
                  setAttemptNotice('');
                  setResetMessage('');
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
                  setAttemptNotice('');
                  setResetMessage('');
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

            {attemptNotice && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-semibold">
                {attemptNotice}
              </div>
            )}

            {resetMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 font-semibold">
                {resetMessage}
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
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-sm sm:text-base font-bold text-slate-900">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={resetSending}
                      onClick={handleForgotPassword}
                      className="text-xs sm:text-sm font-bold text-blue-700 hover:text-blue-900 underline whitespace-nowrap"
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
                disabled={authSubmitting || (mode === 'login' && isLocked)}
                className="w-full py-3.5 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm sm:text-base font-bold shadow-sm disabled:opacity-60 transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {authSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {mode === 'register'
                    ? 'Submit Application & Open Portal Setup'
                    : isLocked
                      ? 'Temporarily Locked'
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

  // POST-REGISTRATION 20-SECOND IDENTITY VERIFICATION PRESENTATION
  if (verificationPendingAfterRegister && verificationPhase !== 'complete') {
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
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="bg-blue-950 text-white rounded-2xl p-5 sm:p-7 flex items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-blue-900 border border-blue-400/50 overflow-hidden flex items-center justify-center shrink-0">
                {capturedPhotoUrl ? (
                  <img
                    src={capturedPhotoUrl}
                    alt="Captured applicant face"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Camera className="w-7 h-7 text-blue-200" />
                )}
                {capturedPhotoUrl && (
                  <div className="scanner-bar absolute top-0 bottom-0 w-1/5 bg-cyan-300/60 border-x border-cyan-200 pointer-events-none" />
                )}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-300 block">
                  Identity Verification Check
                </span>
                <h1 className="text-xl sm:text-2xl font-extrabold truncate">
                  Verified Applicant Dashboard
                </h1>
                <p className="text-xs sm:text-sm text-blue-200 truncate">{user.email}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 font-semibold leading-relaxed">
              Identity verification in progress. Please keep this page open and do not refresh or
              close the window until verification is complete.
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <span>
                  {verificationPhase === 'capture'
                    ? 'Stage 1: Live Photograph Capture'
                    : 'Stage 2: Passport Document Visual Scan'}
                </span>
                <span>{verificationProgress}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-700 transition-all duration-200"
                  style={{ width: `${verificationProgress}%` }}
                />
              </div>
            </div>

            <input
              ref={scanCameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleCapturePhotoForVerification}
              className="hidden"
            />

            {verificationPhase === 'capture' ? (
              <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-4 text-center">
                <p className="text-sm sm:text-base font-bold text-slate-900">
                  Stage 1 – Capture a Live Photograph
                </p>
                <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
                  Take a live photograph with your camera to begin the ~20-second visual face and
                  passport scan preview.
                </p>
                <button
                  type="button"
                  onClick={() => scanCameraInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Capture Live Photograph</span>
                </button>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-5 items-center">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Live Photograph Scan
                  </p>
                  <div className="relative h-52 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {capturedPhotoUrl ? (
                      <img
                        src={capturedPhotoUrl}
                        alt="Live face verification scan"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-10 h-10 text-slate-400" />
                    )}
                    <div className="scanner-bar absolute top-0 bottom-0 w-1/5 bg-cyan-400/50 border-x-2 border-cyan-200 pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <ScanLine className="w-4 h-4 text-blue-700" />
                    <span>Submitted Passport Visual Scan</span>
                  </p>
                  <div className="relative h-52 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {application?.passportUrl ? (
                      <img
                        src={application.passportUrl}
                        alt="Submitted passport document"
                        className="w-full h-full object-contain bg-slate-900"
                      />
                    ) : (
                      <div className="text-center p-4 space-y-1">
                        <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                        <p className="text-xs font-semibold text-slate-600">
                          Passport document on file
                        </p>
                      </div>
                    )}
                    <div className="scanner-bar absolute top-0 bottom-0 w-1/5 bg-blue-400/45 border-x-2 border-blue-200 pointer-events-none" />
                  </div>
                </div>
              </div>
            )}

            {verificationNotice && (
              <p className="text-xs text-slate-600 font-medium">{verificationNotice}</p>
            )}

            <p className="text-xs text-slate-500">
              Visual presentation only: scanning animations display live capture and submitted
              passport imagery and do not represent standalone biometric or UKVI verification.
            </p>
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
          <div className="flex items-center gap-4 min-w-0">
            {capturedPhotoUrl && (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-blue-900 border border-blue-400/50 overflow-hidden shrink-0">
                <img
                  src={capturedPhotoUrl}
                  alt="Applicant profile"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-300 block">
                Verified Applicant Dashboard
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5 truncate">
                {application?.fullName || user.email}
              </h1>
              <p className="text-xs sm:text-sm text-blue-200 truncate">{user.email}</p>
            </div>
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
