'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import { ref, get, onValue, update } from 'firebase/database';
import { auth, db } from '@/lib/firebase';
import {
  Menu,
  X,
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
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  User,
  FolderOpen,
  Camera,
  ScanLine,
  Bell,
  Copy,
  Check,
  Wallet,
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

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const TOTAL_VERIFICATION_MS = 20000;

const CRYPTO_WALLETS = {
  btc: {
    label: 'BTC Bitcoin',
    address: '16GZmP9ybu1m1wYvzG5D4Q6aCrxn3ebYgU',
  },
  trx: {
    label: 'USDT (TRC20)',
    address: 'TJKxnXkwhH8fC9qY9g8YXvCoHSqyZ1oR12',
  },
  bsc: {
    label: 'USDT (BEP20)',
    address: '0x4f8179631d4af8e05ae09b1182813ee65d421918',
  },
};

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

async function triggerPhoneNotifications(email) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') return;

    const storageKey = `ecuk_last_phone_notice_${email}`;
    const lastSent = Number(localStorage.getItem(storageKey) || 0);
    if (Date.now() - lastSent < TWELVE_HOURS_MS) return;

    new Notification('Elderlycare UK – Ongoing Application', {
      body: 'Your UK sponsorship application is active. Need assistance? Contact Live Support anytime in your portal.',
      icon: '/Elderlycarevid/Elderlycareuklogo.png',
    });

    setTimeout(() => {
      new Notification('Elderlycare UK – 24-Hour CoS Fee Window', {
        body: 'Reminder: Complete your Certificate of Sponsorship (CoS) €120 processing fee within the 24-hour window on your Applicant Portal.',
        icon: '/Elderlycarevid/Elderlycareuklogo.png',
      });
    }, 4000);

    localStorage.setItem(storageKey, String(Date.now()));
  } catch {
    // ignore unsupported mobile browser restrictions
  }
}

function PortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [portalMenuOpen, setPortalMenuOpen] = useState(false);
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [attemptNotice, setAttemptNotice] = useState('');
  const [setupBanner, setSetupBanner] = useState(false);

  const [verificationActive, setVerificationActive] = useState(false);
  const [verificationStep, setVerificationStep] = useState('live_check');
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState('');
  const [verificationProgress, setVerificationProgress] = useState(0);
  const scanCameraInputRef = useRef(null);

  const [application, setApplication] = useState(null);
  const [appLoading, setAppLoading] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState('');
  const [personalDetailsOpen, setPersonalDetailsOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // €120 Payment Screen state (Card & Crypto only)
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('select'); // 'select' | 'card' | 'crypto'
  const [cryptoNet, setCryptoNet] = useState('btc'); // 'btc' | 'trx' | 'bsc'
  const [copiedWallet, setCopiedWallet] = useState(false);
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardError, setCardError] = useState('');

  useEffect(() => {
    const isSetup = searchParams.get('setup') === '1';
    const queryEmail = searchParams.get('email') || '';

    if (queryEmail) {
      setEmail(queryEmail);
      try {
        localStorage.setItem('ecuk_last_portal_email', queryEmail.trim().toLowerCase());
      } catch {
        // ignore
      }
    }

    const checkPendingSetup = async () => {
      const targetEmail = (queryEmail || '').trim().toLowerCase();
      if (!isSetup || !targetEmail) {
        setSetupBanner(false);
        return;
      }
      try {
        const emailKey = targetEmail.replace(/\./g, ',');
        const snap = await get(ref(db, `applicantIndex/${emailKey}`));
        const data = snap.val();
        if (data?.portalAccountCreated) {
          setSetupBanner(false);
          setMode('login');
        } else {
          setMode('register');
          setSetupBanner(true);
        }
      } catch {
        setSetupBanner(false);
      }
    };

    checkPendingSetup();
  }, [searchParams]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setSetupBanner(false);
        triggerPhoneNotifications(firebaseUser.email || 'applicant');
      }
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

    const interval = setInterval(async () => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / TOTAL_VERIFICATION_MS) * 100));
      setVerificationProgress(pct);

      if (elapsed >= TOTAL_VERIFICATION_MS) {
        clearInterval(interval);
        setVerificationStep('completed');

        if (user?.email) {
          try {
            await fetch('/api/notify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                eventType: 'portal_created',
                email: user.email,
                fullName: application?.fullName || 'Applicant',
                applicationId: application?.applicationId || '',
                role: application?.role || '',
              }),
            });
          } catch {
            // non-blocking
          }
          triggerPhoneNotifications(user.email);
        }
      }
    }, 200);

    return () => clearInterval(interval);
  }, [verificationActive, verificationStep, user, application]);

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
    setAttemptNotice('');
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

      await createUserWithEmailAndPassword(auth, normalizedEmail, password);

      await update(ref(db, `applicantIndex/${emailKey}`), {
        portalAccountCreated: true,
        portalCreatedAt: Date.now(),
      });

      saveAttemptState(normalizedEmail, { failedCount: 0, lockedUntil: 0 });
      localStorage.removeItem('ecuk_pending_portal_registration');
      setSetupBanner(false);
      setVerificationActive(true);
      setVerificationStep('live_check');
      setVerificationProgress(0);
    } catch (err) {
      const code = err?.code || err?.message || '';
      if (code.includes('auth/email-already-in-use')) {
        setSetupBanner(false);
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

      if (code.includes('auth/user-not-found') && idxData && !idxData.portalAccountCreated) {
        setAuthError(MSG_NO_PASSWORD_YET);
      } else if (
        code.includes('auth/wrong-password') ||
        code.includes('auth/invalid-credential') ||
        code.includes('auth/user-not-found')
      ) {
        setAuthError(MSG_WRONG_PASSWORD);
        recordFailedLoginAttempt(normalizedEmail);
      } else {
        setAuthError(`${MSG_TEMPORARY_ISSUE} (${code || 'unknown'})`);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    setAuthError('');
    setAttemptNotice('');
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail) {
      try {
        localStorage.setItem('ecuk_last_portal_email', normalizedEmail);
      } catch {
        // ignore
      }
    }
    router.push(
      normalizedEmail
        ? `/portal/reset-password?email=${encodeURIComponent(normalizedEmail)}`
        : '/portal/reset-password'
    );
  };

  const handleCardSubmit = async (e) => {
    e.preventDefault();
    setCardError('');
    const cleanDigits = cardNumber.replace(/\D/g, '');
    if (!cardHolder.trim() || cleanDigits.length < 13 || !/^\d{2}\/\d{2}$/.test(cardExpiry) || cardCvv.replace(/\D/g, '').length < 3) {
      setCardError('Please enter valid cardholder name, card number, expiry (MM/YY), and CVV.');
      return;
    }

    try {
      await fetch('/api/payment/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'card_submitted',
          method: 'Card',
          currency: 'EUR',
          amount: '€120',
          cardholder: cardHolder.trim(),
          cardLast4: cleanDigits.slice(-4),
          email: user?.email || '',
        }),
      });
    } catch {
      // non-blocking
    }

    setPaymentNotice('€120 Card payment submitted for verification.');
    setPaymentOpen(false);
    setPaymentMethod('select');
  };

  const handleCopyWallet = () => {
    const addr = CRYPTO_WALLETS[cryptoNet]?.address || '';
    if (!addr) return;
    navigator.clipboard?.writeText(addr);
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 2000);
  };

  if (authLoading) {
    return (
      <div className="py-16 text-center text-base font-semibold text-slate-700">
        Loading...
      </div>
    );
  }

  if (!user) {
    const activeGuard = getAttemptState(email);
    const isLocked = activeGuard.lockedUntil > nowMs;

    return (
      <div className="min-h-screen bg-slate-50">
        <header className="bg-blue-950 text-white border-b border-blue-800">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <Link href="/" className="font-extrabold text-base sm:text-lg truncate">
              Elderlycare UK Portal
            </Link>
            <button
              type="button"
              onClick={() => setPortalMenuOpen((prev) => !prev)}
              aria-label="Toggle Portal Menu"
              className="p-2 rounded-xl border border-blue-700 bg-blue-900 hover:bg-blue-800 text-white transition"
            >
              {portalMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {portalMenuOpen && (
            <div className="bg-blue-950 border-t border-blue-800 px-4 py-3 space-y-1.5">
              <div className="max-w-5xl mx-auto flex flex-col gap-1">
                <Link
                  href="/"
                  onClick={() => setPortalMenuOpen(false)}
                  className="px-3 py-2 rounded-xl text-sm font-bold text-white hover:bg-blue-900"
                >
                  Home
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setPortalMenuOpen(false)}
                  className="px-3 py-2 rounded-xl text-sm font-bold text-white hover:bg-blue-900"
                >
                  Applicant Portal
                </Link>
                <Link
                  href="/apply"
                  onClick={() => setPortalMenuOpen(false)}
                  className="px-3 py-2 rounded-xl text-sm font-bold bg-blue-600 text-white"
                >
                  Apply
                </Link>
              </div>
            </div>
          )}
        </header>

        <div className="py-6 sm:py-10">
          <div className="max-w-lg mx-auto px-4 sm:px-6">
            {setupBanner && (
              <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                <p className="text-sm font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Application Submitted</span>
                </p>
                <p className="text-sm text-emerald-800">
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
                  }}
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition whitespace-nowrap ${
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
                  }}
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition whitespace-nowrap ${
                    mode === 'register' ? 'bg-white text-blue-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-medium space-y-2">
                  <p>{authError}</p>
                  {authError === MSG_NO_APPLICATION && (
                    <Link
                      href="/apply"
                      className="inline-flex items-center gap-1.5 text-blue-800 font-bold underline whitespace-nowrap"
                    >
                      <span>Apply Now</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </Link>
                  )}
                </div>
              )}

              {attemptNotice && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-950 font-semibold">
                  {attemptNotice}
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
                    onChange={(e) => {
                      setEmail(e.target.value);
                      try {
                        localStorage.setItem(
                          'ecuk_last_portal_email',
                          e.target.value.trim().toLowerCase()
                        );
                      } catch {
                        // ignore
                      }
                    }}
                    readOnly={setupBanner && Boolean(email)}
                    placeholder="Enter your application email"
                    className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                      setupBanner && email ? 'bg-slate-100 font-semibold' : 'bg-white'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-sm font-bold text-slate-900">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-bold text-blue-700 hover:text-blue-900 underline shrink-0 whitespace-nowrap"
                      >
                        Forgot Password?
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
                      className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold shadow-xs disabled:opacity-60 transition flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {authSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
                  <span>
                    {mode === 'register'
                      ? 'Create Account'
                      : isLocked
                        ? 'Locked'
                        : 'Sign In'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (verificationActive) {
    return (
      <div className="py-6 sm:py-10">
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
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
            {verificationStep === 'live_check' && (
              <>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Live Check</h2>
                <p className="text-sm sm:text-base text-slate-700">
                  Capture a live photo of your face so we can match it against your uploaded
                  international passport photo page.
                </p>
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
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Start Check</span>
                </button>
              </>
            )}

            {verificationStep === 'scanning' && (
              <>
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Matching Captured Face &amp; Passport Photo Page</span>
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
                        alt="Uploaded International Passport"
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
                    Live check successfully completed
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setVerificationActive(false)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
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

  // €120 Payment Screen (Card & Crypto only)
  if (paymentOpen) {
    const activeWallet = CRYPTO_WALLETS[cryptoNet] || CRYPTO_WALLETS.btc;

    return (
      <div className="py-6 sm:py-10 px-4">
        <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <span className="inline-block text-xs font-bold uppercase tracking-wider text-blue-700">
                CoS Processing Fee
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">Pay €120</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setCardError('');
                if (paymentMethod === 'select') {
                  setPaymentOpen(false);
                } else {
                  setPaymentMethod('select');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back</span>
            </button>
          </div>

          {paymentMethod === 'select' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Select your preferred payment method to complete your <strong>€120</strong> fee:
              </p>

              <button
                type="button"
                onClick={() => {
                  setCardError('');
                  setPaymentMethod('card');
                }}
                className="w-full p-4 rounded-xl border border-slate-300 hover:border-blue-600 hover:bg-blue-50/50 transition flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="w-5 h-5 text-blue-700 shrink-0" />
                  <div>
                    <p className="text-sm sm:text-base font-bold text-slate-950">Card</p>
                    <p className="text-xs text-slate-500">Debit or Credit Card · €120</p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-blue-900">€120 →</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCopiedWallet(false);
                  setPaymentMethod('crypto');
                }}
                className="w-full p-4 rounded-xl border border-slate-300 hover:border-blue-600 hover:bg-blue-50/50 transition flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 text-blue-700 shrink-0" />
                  <div>
                    <p className="text-sm sm:text-base font-bold text-slate-950">Crypto</p>
                    <p className="text-xs text-slate-500">BTC, USDT (TRC20), USDT (BEP20) · €120</p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-blue-900">€120 →</span>
              </button>
            </div>
          )}

          {paymentMethod === 'card' && (
            <form onSubmit={handleCardSubmit} className="space-y-4">
              {cardError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                  {cardError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  required
                  value={cardHolder}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="Full name on card"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Card Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={cardNumber}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 16);
                    setCardNumber(digits.replace(/(\d{4})(?=\d)/g, '$1 '));
                  }}
                  placeholder="1234 5678 9012 3456"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Expiry (MM/YY)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setCardExpiry(
                        digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
                      );
                    }}
                    placeholder="MM/YY"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">CVV</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="123"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition"
              >
                Pay €120
              </button>
            </form>
          )}

          {paymentMethod === 'crypto' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCryptoNet('btc');
                    setCopiedWallet(false);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    cryptoNet === 'btc'
                      ? 'bg-blue-950 text-white border-blue-950'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  BTC
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCryptoNet('trx');
                    setCopiedWallet(false);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    cryptoNet === 'trx'
                      ? 'bg-blue-950 text-white border-blue-950'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  USDT TRC20
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCryptoNet('bsc');
                    setCopiedWallet(false);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                    cryptoNet === 'bsc'
                      ? 'bg-blue-950 text-white border-blue-950'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  USDT BEP20
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-center">
                <p className="text-xl font-extrabold text-slate-950">€120</p>
                <p className="text-xs font-bold text-blue-900">Network: {activeWallet.label}</p>
                <div className="p-3 rounded-lg bg-white border border-slate-200 font-mono text-xs text-slate-900 break-all">
                  {activeWallet.address}
                </div>
                <button
                  type="button"
                  onClick={handleCopyWallet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800"
                >
                  {copiedWallet ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Wallet Address</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const shortRefId = application?.applicationId
    ? application.applicationId.slice(-8).toUpperCase()
    : '4VWO0KZJ';
  const issuedAt = application?.cosWindowIssuedAt || nowMs;
  const countdown = formatCountdown(issuedAt + TWENTY_FOUR_HOURS_MS - nowMs);

  return (
    <div className="py-5 sm:py-8">
      <style jsx>{`
        @keyframes newsMarquee {
          0% {
            transform: translateX(100%);
          }
          100% {
            transform: translateX(-100%);
          }
        }
        .portal-news-ticker {
          display: inline-block;
          white-space: nowrap;
          animation: newsMarquee 22s linear infinite;
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="bg-blue-950 text-white rounded-xl px-3 py-2 overflow-hidden border border-blue-800">
          <div className="portal-news-ticker text-xs sm:text-sm font-bold">
            NOTICE: Your UK sponsorship application is active — Complete your Certificate of
            Sponsorship (CoS) €120 processing fee within the 24-hour window or contact Live
            Support for assistance.
          </div>
        </div>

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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(`ecuk_last_phone_notice_${user.email}`);
                triggerPhoneNotifications(user.email || 'applicant');
              }}
              title="Enable Phone Alerts"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold transition whitespace-nowrap"
            >
              <Bell className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Alerts</span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold transition whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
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
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 text-white text-sm font-bold whitespace-nowrap"
            >
              <span>Apply Now</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 flex items-center gap-2">
                  <Clock className="w-6 h-6 text-blue-700 shrink-0" />
                  <span>Application Status</span>
                </h2>
                <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap">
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
                  Your application is now undergoing additional review. Please check your
                  registered email address and applicant portal for updates.
                </p>
              </div>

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
                      <dt className="text-slate-500 font-semibold">Phone</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Nationality</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">
                        {application.nationality}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-semibold">Role</dt>
                      <dd className="font-bold text-slate-900 mt-0.5">{application.role}</dd>
                    </div>
                  </dl>
                )}
              </div>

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
                  <p className="text-[11px] uppercase tracking-wider text-blue-200 font-bold whitespace-nowrap">
                    Standard Fee
                  </p>
                  <p className="text-lg sm:text-2xl font-extrabold whitespace-nowrap">€120</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-700">24-Hour Payment Window</p>
                  <p className="text-xs text-slate-500">
                    {countdown.expired ? 'Window expired' : 'Remaining time'}
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-extrabold px-2.5 py-1 rounded-lg shrink-0 whitespace-nowrap ${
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
                onClick={() => {
                  setPaymentMethod('select');
                  setPaymentOpen(true);
                }}
                className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Pay CoS Fee (€120)</span>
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
