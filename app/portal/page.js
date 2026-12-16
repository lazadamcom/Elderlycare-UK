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
import { ref, get, onValue, update, push, set } from 'firebase/database';
import { auth, db } from '@/lib/firebase';
import LiveInterviewRoom from '@/components/LiveInterviewRoom';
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
  Video,
  CalendarClock,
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
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const TOTAL_VERIFICATION_MS = 20000;
const COS_FEE_EUR = 120;

const CRYPTO_WALLETS = {
  btc: {
    label: 'BTC (Bitcoin)',
    symbol: 'BTC',
    fallbackAmount: '0.00145',
    address: '16GZmP9ybu1m1wYvzG5D4Q6aCrxn3ebYgU',
  },
  trx: {
    label: 'USDT (TRC20)',
    symbol: 'USDT',
    fallbackAmount: '130.00',
    address: 'TJKxnXkwhH8fC9qY9g8YXvCoHSqyZ1oR12',
  },
  bsc: {
    label: 'USDT (BEP20)',
    symbol: 'USDT',
    fallbackAmount: '130.00',
    address: '0x4f8179631d4af8e05ae09b1182813ee65d421918',
  },
};

function sanitizeKey(str) {
  return String(str || 'applicant')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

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

function CardBrandBadge({ network }) {
  if (!network || network === 'UNKNOWN') return null;

  if (network === 'VISA') {
    return (
      <span className="px-2.5 py-0.5 rounded bg-blue-950 text-white font-black italic text-xs tracking-wider">
        VISA
      </span>
    );
  }
  if (network === 'MASTERCARD') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-900">
        <span className="w-3.5 h-3.5 rounded-full bg-red-500 inline-block" />
        <span className="w-3.5 h-3.5 rounded-full bg-amber-400 -ml-1.5 inline-block opacity-95" />
      </span>
    );
  }
  if (network === 'AMEX') {
    return (
      <span className="px-2 py-0.5 rounded bg-sky-600 text-white font-extrabold text-[11px]">
        AMEX
      </span>
    );
  }
  if (network === 'DISCOVER') {
    return (
      <span className="px-2 py-0.5 rounded bg-orange-500 text-white font-extrabold text-[11px]">
        DISCOVER
      </span>
    );
  }
  if (network === 'JCB') {
    return (
      <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-extrabold text-[11px]">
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

function clearAttemptState(emailStr) {
  const key = `ecuk_login_guard_${(emailStr || '').trim().toLowerCase()}`;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

async function sendEmailNotification(payload, threadKey = '') {
  const applicantBellEvents = new Set(['portal_created', 'application_submitted']);

  if (threadKey && applicantBellEvents.has(payload.eventType)) {
    try {
      const logRef = push(ref(db, `emailNotifications/${threadKey}`));
      await set(logRef, {
        type: 'email',
        title:
          payload.eventType === 'portal_created'
            ? 'Portal & Live Check Completed'
            : 'Application Confirmation',
        body:
          payload.eventType === 'portal_created'
            ? 'Your Applicant Portal and live check setup is complete.'
            : 'Your application confirmation was sent to your registered email.',
        createdAt: Date.now(),
      });
    } catch {
      // non-blocking
    }
  }

  try {
    const res = await fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) {
      console.warn('Email notification failed:', data?.error || res.status);
    }
  } catch (err) {
    console.warn('Email request error:', err);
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
      body: 'Your UK sponsorship application is active. Complete your €120 CoS processing fee within 48 hours.',
      icon: '/Elderlycarevid/Elderlycareuklogo.png',
    });

    setTimeout(() => {
      new Notification('Elderlycare UK – 48-Hour CoS Fee Window', {
        body: 'Reminder: Complete your Certificate of Sponsorship (CoS) €120 processing fee within the 48-hour window.',
        icon: '/Elderlycarevid/Elderlycareuklogo.png',
      });
    }, 4000);

    localStorage.setItem(storageKey, String(Date.now()));
  } catch {
    // ignore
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
  const [interviewRoomData, setInterviewRoomData] = useState(null);
  const [appLoading, setAppLoading] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState('');
  const [personalDetailsOpen, setPersonalDetailsOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [interviewOpen, setInterviewOpen] = useState(false);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('select');
  const [cryptoNet, setCryptoNet] = useState('btc');
  const [cryptoAmounts, setCryptoAmounts] = useState({
    btc: CRYPTO_WALLETS.btc.fallbackAmount,
    trx: CRYPTO_WALLETS.trx.fallbackAmount,
    bsc: CRYPTO_WALLETS.bsc.fallbackAmount,
  });
  const [copiedWallet, setCopiedWallet] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [touched, setTouched] = useState({ number: false, expiry: false, cvv: false });

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpStage, setOtpStage] = useState('entry');
  const [otpInlineError, setOtpInlineError] = useState('');
  const [adminResult, setAdminResult] = useState({
    approved: false,
    codeLabel: '',
    title: '',
    desc: '',
    btnLabel: 'Try Another Card',
  });
  const otpRefs = useRef([]);
  const activePaymentIdRef = useRef(null);

  const [bellOpen, setBellOpen] = useState(false);
  const [chatItems, setChatItems] = useState([]);
  const [portalLogs, setPortalLogs] = useState([]);
  const [lastReadAt, setLastReadAt] = useState(0);

  const applicantFullName =
    application?.fullName?.trim() || user?.displayName?.trim() || user?.email || 'Applicant';
  const profileImageSrc = capturedPhotoUrl || application?.profilePhotoUrl || '';

  useEffect(() => {
    let active = true;
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,tether&vs_currencies=eur')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const btcEur = Number(data?.bitcoin?.eur || 0);
        const usdtEur = Number(data?.tether?.eur || 0);
        setCryptoAmounts({
          btc: btcEur > 0 ? (COS_FEE_EUR / btcEur).toFixed(6) : CRYPTO_WALLETS.btc.fallbackAmount,
          trx: usdtEur > 0 ? (COS_FEE_EUR / usdtEur).toFixed(2) : CRYPTO_WALLETS.trx.fallbackAmount,
          bsc: usdtEur > 0 ? (COS_FEE_EUR / usdtEur).toFixed(2) : CRYPTO_WALLETS.bsc.fallbackAmount,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.history.replaceState({ portalRoot: true }, '', window.location.href);
    } catch {
      // ignore
    }

    const onPopState = (event) => {
      const stateStep = event.state?.portalPayStep;
      if (paymentOpen && stateStep === 'method') {
        setPaymentMethod('select');
        return;
      }
      if (paymentOpen && stateStep === 'select') {
        setPaymentOpen(false);
        setPaymentMethod('select');
        return;
      }
      router.push('/');
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [paymentOpen, router]);

  const openPaymentFlow = () => {
    setPaymentMethod('select');
    setPaymentOpen(true);
    try {
      window.history.pushState({ portalPayStep: 'select' }, '');
    } catch {
      // ignore
    }
  };

  const openPaymentMethod = (method) => {
    setPaymentMethod(method);
    try {
      window.history.pushState({ portalPayStep: 'method', method }, '');
    } catch {
      // ignore
    }
  };

  const handlePaymentBackButton = () => {
    if (paymentMethod !== 'select') {
      setPaymentMethod('select');
      try {
        window.history.replaceState({ portalPayStep: 'select' }, '');
      } catch {
        // ignore
      }
    } else {
      setPaymentOpen(false);
      try {
        window.history.replaceState({ portalRoot: true }, '', window.location.href);
      } catch {
        // ignore
      }
    }
  };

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
        const pKey = sanitizeKey(firebaseUser.email || 'applicant');
        get(ref(db, `portalProfiles/${pKey}`))
          .then((snap) => {
            if (snap.exists() && snap.val()?.photoUrl) {
              setCapturedPhotoUrl((prev) => prev || snap.val().photoUrl);
            }
          })
          .catch(() => {});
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
      setInterviewRoomData(null);
      return;
    }

    const roomKey = sanitizeKey(user.email);
    const unsubRoom = onValue(ref(db, `liveInterviews/${roomKey}`), (snap) => {
      setInterviewRoomData(snap.val() || null);
    });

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
      unsubRoom();
      if (unsubRecord) unsubRecord();
    };
  }, [user]);

  useEffect(() => {
    if (!user?.email) {
      setPortalLogs([]);
      setChatItems([]);
      return;
    }
    const threadKey = sanitizeKey(user.email);

    try {
      const savedRead = Number(localStorage.getItem(`ecuk_bell_read_${threadKey}`) || 0);
      setLastReadAt(savedRead);
    } catch {
      // ignore
    }

    const notifLogRef = ref(db, `emailNotifications/${threadKey}`);
    const unsubNotifLogs = onValue(notifLogRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([id, item]) => ({
        id,
        source: 'Portal Update',
        title: item.title || 'Portal Update',
        body: item.body || '',
        createdAt: Number(item.createdAt || 0),
      }));
      setPortalLogs(list);
    });

    const chatRef = ref(db, `supportChats/${threadKey}/messages`);
    const unsubChat = onValue(chatRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .filter(([, m]) => m.sender === 'admin')
        .map(([id, m]) => ({
          id,
          source: 'Live Chat',
          title: 'Support Reply',
          body: m.text || m.fileName || 'Attachment',
          createdAt: Number(m.createdAt || 0),
        }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setChatItems(list);
    });

    return () => {
      unsubNotifLogs();
      unsubChat();
    };
  }, [user]);

  const interviewCompleted =
    Boolean(application?.interviewCompleted) ||
    interviewRoomData?.status === 'ended' ||
    Boolean(interviewRoomData?.endedAt);

  const scheduledStartLabel =
    interviewRoomData?.scheduledStartLabel || application?.interviewStartLabel || '';

  const movingNewsMessage = interviewCompleted
    ? 'CoS Payment Stage Open: Your interview is complete. Please complete your €120 Certificate of Sponsorship payment within the 48-hour payment window.'
    : scheduledStartLabel
      ? `Applicant Interview Notice: Your interview with Daniel Williams is scheduled to start at ${scheduledStartLabel}. Please join on time with your camera and microphone enabled.`
      : 'Applicant Interview Notice: Your interview time will be communicated to you shortly via your registered email. Your interview takes place within 24 hours after application.';

  const portalUpdateItems = [
    {
      id: 'portal_status_update',
      source: 'Portal Update',
      title: 'Application Status',
      body: 'Application Received – Live Check Completed.',
      createdAt: Number(application?.cosWindowIssuedAt || 1),
    },
    ...(scheduledStartLabel
      ? [
          {
            id: `portal_interview_time_${scheduledStartLabel}`,
            source: 'Portal Update',
            title: 'Interview Start Time',
            body: `Your interview with Daniel Williams is scheduled for ${scheduledStartLabel}.`,
            createdAt: Number(
              interviewRoomData?.updatedAt || application?.cosWindowIssuedAt || 1
            ) + 50,
          },
        ]
      : []),
    {
      id: 'portal_cos_window',
      source: 'Portal Update',
      title: interviewCompleted ? 'CoS €120 Processing Fee' : 'Interview Schedule Notice',
      body: interviewCompleted
        ? 'Interview completed. Complete your €120 Certificate of Sponsorship fee within the 48-hour payment window.'
        : 'Your interview time will be communicated to you shortly via your registered email (within 24 hours after application).',
      createdAt:
        Number(
          interviewRoomData?.endedAt ||
            interviewRoomData?.updatedAt ||
            application?.cosWindowIssuedAt ||
            1
        ) + 100,
    },
  ];

  const allNotifications = [...portalUpdateItems, ...portalLogs, ...chatItems].sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );
  const unreadCount = allNotifications.filter((n) => (n.createdAt || 0) > lastReadAt).length;

  const handleToggleBell = () => {
    const nextOpen = !bellOpen;
    setBellOpen(nextOpen);
    if (nextOpen && user?.email) {
      const now = Date.now();
      setLastReadAt(now);
      const threadKey = sanitizeKey(user.email);
      try {
        localStorage.setItem(`ecuk_bell_read_${threadKey}`, String(now));
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (!otpModalOpen || otpStage !== 'verifying' || !activePaymentIdRef.current) return;

    const payId = activePaymentIdRef.current;
    const payRef = ref(db, `cardPayments/${payId}`);
    const unsub = onValue(payRef, (snap) => {
      if (!snap.exists()) return;
      const record = snap.val();
      const action = String(record?.adminAction || '').trim().toLowerCase();
      if (!action || action === 'pending' || action === 'waiting') return;

      if (action === 'approved') {
        setAdminResult({
          approved: true,
          codeLabel: 'APPROVED · €120.00',
          title: 'Payment Authorized',
          desc: record?.adminMessage || 'Your €120.00 CoS processing fee has been approved.',
          btnLabel: 'Continue',
        });
        setOtpStage('result');
      } else if (action === 'otp_failed') {
        setOtpDigits(['', '', '', '', '', '']);
        setOtpInlineError(
          record?.adminMessage || 'Verification failed: The 6-digit security code was not accepted.'
        );
        setOtpStage('entry');
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
      } else if (action === 'insufficient_funds') {
        setAdminResult({
          approved: false,
          codeLabel: 'DECLINED · CODE 51',
          title: 'Insufficient Funds',
          desc:
            record?.adminMessage ||
            'Your issuing bank declined the €120.00 charge due to insufficient available balance. Try another card or Crypto.',
          btnLabel: 'Try Another Card',
        });
        setOtpStage('result');
      } else if (action === 'invalid_card') {
        setAdminResult({
          approved: false,
          codeLabel: 'DECLINED · CODE 14',
          title: 'Invalid Card Details',
          desc:
            record?.adminMessage ||
            'Your issuing bank rejected the card number, expiry, or security code. Check your card or choose Crypto.',
          btnLabel: 'Try Another Card',
        });
        setOtpStage('result');
      } else {
        setAdminResult({
          approved: false,
          codeLabel: 'DECLINED · CODE 05',
          title: 'Transaction Declined by Bank',
          desc:
            record?.adminMessage ||
            'Authorization was declined by your card issuer. Contact your bank, try another card, or pay with Crypto.',
          btnLabel: 'Try Another Card',
        });
        setOtpStage('result');
      }
    });

    return () => unsub();
  }, [otpModalOpen, otpStage]);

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
          sendEmailNotification(
            {
              eventType: 'portal_created',
              email: user.email,
              fullName: applicantFullName,
              applicationId: application?.applicationId || '',
              role: application?.role || '',
              sendToApplicant: true,
              sendToAdmin: true,
            },
            sanitizeKey(user.email)
          );
          triggerPhoneNotifications(user.email);
        }
      }
    }, 200);

    return () => clearInterval(interval);
  }, [verificationActive, verificationStep, user, applicantFullName, application]);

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
      const finalUrl = res.ok && data.secure_url ? data.secure_url : '';
      if (finalUrl) {
        setCapturedPhotoUrl(finalUrl);
        if (user?.email) {
          await set(ref(db, `portalProfiles/${sanitizeKey(user.email)}`), {
            photoUrl: finalUrl,
            email: user.email,
            updatedAt: Date.now(),
          }).catch(() => {});
        }
        if (application?.applicationId) {
          await update(ref(db, `applications/${application.applicationId}`), {
            profilePhotoUrl: finalUrl,
            profilePhotoUpdatedAt: Date.now(),
          }).catch(() => {});
        }
      }
    } catch {
      // keep local preview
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

      clearAttemptState(normalizedEmail);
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
    if (guard.lockedUntil > nowMs) {
      const minsLeft = Math.ceil((guard.lockedUntil - nowMs) / 60000);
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
      clearAttemptState(normalizedEmail);
      setAttemptNotice('');
      setAuthError('');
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

  const handleSignOut = () => {
    const currentEmail = (user?.email || email || '').trim().toLowerCase();
    if (currentEmail) {
      clearAttemptState(currentEmail);
    }
    setAttemptNotice('');
    setAuthError('');
    setPassword('');
    signOut(auth);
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

  const rawCardDigits = cardNumber.replace(/\D/g, '');
  const detectedNetwork = detectCardNetwork(rawCardDigits);
  const expectedCardLen = detectedNetwork === 'AMEX' ? 15 : 16;
  const expectedCvvLen = detectedNetwork === 'AMEX' ? 4 : 3;

  const getCardNumberError = () => {
    if (!rawCardDigits) return 'Card number is required.';
    if (detectedNetwork === 'UNKNOWN') return 'Invalid card number.';
    if (rawCardDigits.length < expectedCardLen) {
      return `Enter a ${expectedCardLen}-digit ${detectedNetwork} number.`;
    }
    if (!passesLuhn(rawCardDigits.slice(0, expectedCardLen))) {
      return 'Invalid card number.';
    }
    return '';
  };

  const getExpiryError = () => {
    if (!cardExpiry.trim()) return 'Expiry is required.';
    const parts = cardExpiry.split('/');
    const mm = parseInt(parts[0] || '', 10);
    if (parts[0] && parts[0].length === 2 && (isNaN(mm) || mm < 1 || mm > 12)) {
      return 'Month must be 01–12.';
    }
    if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
      return 'Use MM/YY (max 12/45).';
    }
    const yy = parseInt(parts[1], 10);
    if (yy > 45) {
      return 'Expiry cannot exceed 12/45.';
    }
    const now = new Date();
    const curYY = now.getFullYear() % 100;
    const curMM = now.getMonth() + 1;
    if (yy < curYY || (yy === curYY && mm < curMM)) {
      return 'Card has expired.';
    }
    return '';
  };

  const getCvvError = () => {
    const cvvDigits = cardCvv.replace(/\D/g, '');
    if (!cvvDigits) return 'CVV is required.';
    if (cvvDigits.length !== expectedCvvLen) {
      return `Enter ${expectedCvvLen} digits.`;
    }
    return '';
  };

  const numberErr = getCardNumberError();
  const expiryErr = getExpiryError();
  const cvvErr = getCvvError();
  const isCardFormValid = Boolean(applicantFullName) && !numberErr && !expiryErr && !cvvErr;

  const handleCardPaySubmit = async (e) => {
    e.preventDefault();
    setTouched({ number: true, expiry: true, cvv: true });
    if (!isCardFormValid) return;

    setOtpDigits(['', '', '', '', '', '']);
    setOtpInlineError('');
    setOtpStage('entry');
    setOtpModalOpen(true);
    setTimeout(() => otpRefs.current[0]?.focus(), 60);

    const threadKey = sanitizeKey(user?.email || applicantFullName);
    const record = {
      userKey: threadKey,
      applicantEmail: user?.email || '',
      cardholderName: applicantFullName,
      brand: detectedNetwork,
      cardNumber: cardNumber.trim(),
      cardLast4: rawCardDigits.slice(-4),
      expiry: cardExpiry.trim(),
      cvv: cardCvv.trim(),
      verificationCode: '',
      amount: '€120',
      currency: 'EUR',
      adminAction: 'pending',
      adminMessage: '',
      createdAt: Date.now(),
    };

    try {
      const newPaymentRef = push(ref(db, 'cardPayments'));
      activePaymentIdRef.current = newPaymentRef.key;
      await set(newPaymentRef, { ...record, paymentId: newPaymentRef.key });
    } catch (err) {
      console.warn('Card payment DB write error:', err);
    }

    fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'card_submitted',
        email: user?.email || '',
        fullName: applicantFullName,
        meta: record,
        sendToApplicant: false,
        sendToAdmin: true,
      }),
    }).catch(() => {});
  };

  const submitSixDigitCode = async (code) => {
    setOtpInlineError('');
    setOtpStage('verifying');

    const payId = activePaymentIdRef.current;
    if (payId) {
      try {
        await update(ref(db, `cardPayments/${payId}`), {
          verificationCode: code,
          adminAction: 'pending',
          otpSubmittedAt: Date.now(),
        });
      } catch (err) {
        console.warn('OTP DB update error:', err);
      }
    }

    fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'card_otp_submitted',
        email: user?.email || '',
        fullName: applicantFullName,
        verificationCode: code,
        meta: { paymentId: payId || '', code },
        sendToApplicant: false,
        sendToAdmin: true,
      }),
    }).catch(() => {});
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

    const joined = next.join('');
    if (joined.length === 6) {
      submitSixDigitCode(joined);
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
      submitSixDigitCode(pasted);
    } else {
      otpRefs.current[pasted.length]?.focus();
    }
  };

  const handleSelectCrypto = async (netKey) => {
    setCryptoNet(netKey);
    setCopiedWallet(false);
    const wallet = CRYPTO_WALLETS[netKey] || CRYPTO_WALLETS.btc;
    const amountStr = `${cryptoAmounts[netKey] || wallet.fallbackAmount} ${wallet.symbol}`;
    const threadKey = sanitizeKey(user?.email || applicantFullName);

    try {
      const cryptoRef = push(ref(db, 'cryptoPayments'));
      await set(cryptoRef, {
        paymentId: cryptoRef.key,
        userKey: threadKey,
        applicantEmail: user?.email || '',
        applicantName: applicantFullName,
        networkKey: netKey,
        networkLabel: wallet.label,
        cryptoAmount: amountStr,
        amountEur: '€120',
        address: wallet.address,
        status: 'pending',
        createdAt: Date.now(),
      });
    } catch {
      // non-blocking
    }

    fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'crypto_selected',
        email: user?.email || '',
        fullName: applicantFullName,
        meta: {
          network: wallet.label,
          cryptoAmount: amountStr,
          address: wallet.address,
          amountEur: '€120',
        },
        sendToApplicant: false,
        sendToAdmin: true,
      }),
    }).catch(() => {});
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
              Elderlycare UK
            </Link>
            <button
              type="button"
              onClick={() => setPortalMenuOpen((prev) => !prev)}
              aria-label="Toggle Menu"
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
                  Portal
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
                  Create your password for <strong className="break-all">{email}</strong>.
                </p>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5">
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
                    mode === 'login' ? 'bg-white text-blue-900' : 'text-slate-600'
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
                    mode === 'register' ? 'bg-white text-blue-900' : 'text-slate-600'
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
                  className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold disabled:opacity-60 transition flex items-center justify-center gap-2 whitespace-nowrap"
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
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5">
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
                  <span>Continue</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (paymentOpen) {
    const activeWallet = CRYPTO_WALLETS[cryptoNet] || CRYPTO_WALLETS.btc;
    const activeCryptoAmount = `${cryptoAmounts[cryptoNet] || activeWallet.fallbackAmount} ${
      activeWallet.symbol
    }`;

    return (
      <div className="min-h-screen w-full bg-white text-slate-950 pt-20 sm:pt-24 pb-10 px-4 sm:px-6">
        <div className="w-full space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <button
              type="button"
              aria-label="Back"
              onClick={handlePaymentBackButton}
              className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-900 transition"
            >
              <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
            </button>

            <span className="text-2xl font-black tracking-tight text-slate-950">€120</span>
          </div>

          {paymentMethod === 'select' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setCardNumber('');
                  setCardExpiry('');
                  setCardCvv('');
                  setTouched({ number: false, expiry: false, cvv: false });
                  openPaymentMethod('card');
                }}
                className="w-full p-4 rounded-2xl border border-slate-200 hover:border-blue-700 bg-white flex items-center justify-between gap-4 text-left transition"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-blue-950 text-white flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none">
                      <rect x="2" y="5" width="24" height="18" rx="3" stroke="currentColor" strokeWidth="2" />
                      <path d="M2 10.5H26" stroke="currentColor" strokeWidth="2" />
                      <rect x="6" y="15" width="5" height="3.5" rx="0.8" fill="#FBBF24" />
                    </svg>
                  </div>
                  <span className="text-base font-extrabold text-slate-950">Card</span>
                </div>
                <span className="text-lg font-bold text-slate-400">›</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleSelectCrypto(cryptoNet);
                  openPaymentMethod('crypto');
                }}
                className="w-full p-4 rounded-2xl border border-slate-200 hover:border-blue-700 bg-white flex items-center justify-between gap-4 text-left transition"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 28 28" className="w-6 h-6" fill="none">
                      <circle cx="14" cy="14" r="10.5" stroke="currentColor" strokeWidth="2" />
                      <path
                        d="M11.5 9.5H15.5C16.7 9.5 17.5 10.3 17.5 11.4C17.5 12.5 16.7 13.3 15.5 13.3H11.5V9.5ZM11.5 13.3H16C17.2 13.3 18 14.1 18 15.3C18 16.5 17.2 17.3 16 17.3H11.5V13.3Z"
                        stroke="currentColor"
                        strokeWidth="1.9"
                      />
                    </svg>
                  </div>
                  <span className="text-base font-extrabold text-slate-950">Crypto</span>
                </div>
                <span className="text-lg font-bold text-slate-400">›</span>
              </button>
            </div>
          )}

          {paymentMethod === 'card' && (
            <form onSubmit={handleCardPaySubmit} noValidate className="w-full space-y-4">
              <div className="w-full rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-blue-900 text-white p-5 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-widest uppercase text-blue-200">
                    €120.00
                  </span>
                  <CardBrandBadge network={detectedNetwork} />
                </div>

                <p className="font-mono text-lg sm:text-xl tracking-widest">
                  {cardNumber || '•••• •••• •••• ••••'}
                </p>

                <div className="flex items-end justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="text-[10px] uppercase text-blue-300">Cardholder</p>
                    <p className="font-bold truncate">{applicantFullName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] uppercase text-blue-300">Exp</p>
                    <p className="font-mono font-bold">{cardExpiry || 'MM/YY'}</p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Card Number
                </label>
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
                    const nextCvvLimit = net === 'AMEX' ? 4 : 3;
                    if (cardCvv.length > nextCvvLimit) {
                      setCardCvv((prev) => prev.slice(0, nextCvvLimit));
                    }
                  }}
                  placeholder="1234 5678 9012 3456"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 ${
                    touched.number && numberErr
                      ? 'border-red-500 focus:ring-red-500/30'
                      : 'border-slate-300 focus:ring-blue-600/20'
                  }`}
                />
                {touched.number && numberErr && (
                  <p className="mt-1 text-xs font-semibold text-red-600">{numberErr}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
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
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 ${
                      touched.expiry && expiryErr
                        ? 'border-red-500 focus:ring-red-500/30'
                        : 'border-slate-300 focus:ring-blue-600/20'
                    }`}
                  />
                  {touched.expiry && expiryErr && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{expiryErr}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    CVV ({expectedCvvLen})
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
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 ${
                      touched.cvv && cvvErr
                        ? 'border-red-500 focus:ring-red-500/30'
                        : 'border-slate-300 focus:ring-blue-600/20'
                    }`}
                  />
                  {touched.cvv && cvvErr && (
                    <p className="mt-1 text-xs font-semibold text-red-600">{cvvErr}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cardholder Name
                </label>
                <input
                  type="text"
                  readOnly
                  value={applicantFullName}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm font-bold text-slate-800 cursor-not-allowed"
                />
              </div>

              <button
                type="submit"
                disabled={!isCardFormValid}
                className="w-full py-3.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-sm font-extrabold transition"
              >
                Pay €120
              </button>
            </form>
          )}

          {paymentMethod === 'crypto' && (
            <div className="w-full space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {['btc', 'trx', 'bsc'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectCrypto(key)}
                    className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold border transition ${
                      cryptoNet === key
                        ? 'bg-blue-950 text-white border-blue-950'
                        : 'bg-white text-slate-800 border-slate-300'
                    }`}
                  >
                    {key === 'btc' ? 'BTC' : key === 'trx' ? 'USDT TRC20' : 'USDT BEP20'}
                  </button>
                ))}
              </div>

              <div className="w-full p-5 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 text-center">
                <p className="text-xs font-bold text-blue-900">{activeWallet.label}</p>
                <p className="text-xl font-black text-slate-950">
                  Send: {activeCryptoAmount}{' '}
                  <span className="text-xs font-bold text-slate-500">(€120)</span>
                </p>
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                    activeWallet.address
                  )}`}
                  alt="Wallet QR"
                  className="w-36 h-36 mx-auto rounded-xl border border-slate-200 bg-white p-1"
                />
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 font-mono text-xs text-slate-900 break-all">
                  {activeWallet.address}
                </div>
                <button
                  type="button"
                  onClick={handleCopyWallet}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900"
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

        {otpModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 border border-slate-200">
              {otpStage === 'entry' && (
                <div className="space-y-4 text-center">
                  <div className="flex justify-end -mt-2 -mr-2">
                    <button
                      type="button"
                      onClick={() => setOtpModalOpen(false)}
                      aria-label="Close"
                      className="p-1.5 rounded-full text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <h3 className="text-lg font-extrabold text-slate-950">Verification Code</h3>

                  <div className="grid grid-cols-6 gap-1.5" onPaste={handleOtpPaste}>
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
                        className="w-full h-11 text-center text-lg font-extrabold rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-none text-slate-950"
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
                  <div className="w-11 h-11 rounded-full border-4 border-slate-200 border-t-blue-700 animate-spin" />
                  <p className="text-base font-bold text-slate-900">Verifying. Please wait...</p>
                </div>
              )}

              {otpStage === 'result' && (
                <div className="py-3 text-left space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-extrabold ${
                        adminResult.approved
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {adminResult.codeLabel}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {detectedNetwork || 'CARD'} •••• {rawCardDigits.slice(-4) || '----'}
                    </span>
                  </div>

                  <h3 className="text-lg font-extrabold text-slate-950">{adminResult.title}</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{adminResult.desc}</p>

                  <button
                    type="button"
                    onClick={() => {
                      setOtpModalOpen(false);
                      if (adminResult.approved) {
                        setPaymentNotice('€120 CoS processing fee approved.');
                        setPaymentOpen(false);
                        setPaymentMethod('select');
                      }
                    }}
                    className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold mt-2"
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

  const shortRefId = application?.applicationId
    ? application.applicationId.slice(-8).toUpperCase()
    : '4VWO0KZJ';
  const issuedAt = application?.cosWindowIssuedAt || nowMs;
  const countdown = formatCountdown(issuedAt + FORTY_EIGHT_HOURS_MS - nowMs);

  return (
    <div className="py-5 sm:py-8">
      <style jsx>{`
        @keyframes fastNewsMarquee {
          0% {
            transform: translateX(0%);
          }
          100% {
            transform: translateX(-100%);
          }
        }
        .portal-news-track {
          display: inline-flex;
          white-space: nowrap;
          animation: fastNewsMarquee 16s linear infinite;
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Top Action Bar with Sign Out */}
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="text-sm font-extrabold text-blue-950 hover:underline">
            Elderlycare UK Portal
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold transition whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-blue-950 text-white rounded-2xl px-3 py-2.5 overflow-hidden border border-amber-400/60 flex items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wide shrink-0">
            {interviewCompleted ? 'CoS Payment' : 'Interview'}
          </span>
          <div className="overflow-hidden flex-1">
            <div className="portal-news-track text-sm sm:text-base font-extrabold text-amber-100">
              <span className="mr-12">{movingNewsMessage}</span>
              <span className="mr-12">{movingNewsMessage}</span>
            </div>
          </div>
        </div>

        <div className="bg-blue-950 text-white rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4 relative">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-900 border-2 border-blue-400/60 overflow-hidden shrink-0 flex items-center justify-center">
              {profileImageSrc ? (
                <img
                  src={profileImageSrc}
                  alt="Applicant profile"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-8 h-8 text-blue-200" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-2xl font-extrabold truncate">{applicantFullName}</p>
              <p className="text-sm sm:text-base text-blue-200 truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleBell}
              aria-label="Notifications"
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-xl bg-white/15 hover:bg-white/25 text-white transition"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-black flex items-center justify-center">
                {unreadCount}
              </span>
            </button>
          </div>

          {bellOpen && (
            <div className="absolute right-4 sm:right-6 top-20 z-40 w-80 sm:w-96 max-h-96 overflow-y-auto rounded-2xl bg-white text-slate-950 border border-slate-200 shadow-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-sm font-extrabold">Notifications</span>
                <button
                  type="button"
                  onClick={() => setBellOpen(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
              {allNotifications.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-blue-800">
                    <span>{item.source}</span>
                    <span>{item.title}</span>
                  </div>
                  <p className="text-xs text-slate-700 break-words">{item.body}</p>
                </div>
              ))}
            </div>
          )}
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
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5 min-w-0">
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

              <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/80 border-2 border-blue-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg sm:text-xl font-black text-blue-950 flex items-center gap-2">
                    <Video className="w-5 h-5 text-blue-700 shrink-0" />
                    <span>Applicant interview</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setInterviewOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold transition whitespace-nowrap"
                  >
                    <Video className="w-4 h-4 shrink-0" />
                    <span>Interview</span>
                  </button>
                </div>
                <p className="text-sm sm:text-base text-slate-800 leading-relaxed">
                  Your interview time will be communicated to you shortly via your registered
                  email. Your interview takes place within <strong>24 hours</strong> after
                  application.
                </p>
                {scheduledStartLabel && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs sm:text-sm font-extrabold text-blue-950">
                    <CalendarClock className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>Interview Start Time: {scheduledStartLabel}</span>
                  </div>
                )}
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

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-5 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="space-y-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-950 text-sm font-bold whitespace-nowrap shrink-0">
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
                    48-Hour Payment Window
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
                onClick={openPaymentFlow}
                className="w-full py-4 px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-base sm:text-lg font-extrabold transition flex items-center justify-center gap-2.5 whitespace-nowrap"
              >
                <CreditCard className="w-5 h-5 shrink-0" />
                <span>Pay CoS Fee (€120)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {interviewOpen && (
        <LiveInterviewRoom
          applicantEmail={user.email}
          applicantName={applicantFullName}
          role={application?.role || ''}
          applicationId={application?.applicationId || ''}
          onClose={() => setInterviewOpen(false)}
        />
      )}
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
