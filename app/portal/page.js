'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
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
  Camera,
  FileText,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Bell,
  LogOut,
  Loader2,
  ArrowRight,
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
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');
  const [paymentNotice, setPaymentNotice] = useState('');
  const cameraInputRef = useRef(null);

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

  // Subscribe in real-time to the applicant's record so Admin actions reflect immediately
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

        if (idxData?.applicationId) {
          const appRef = ref(db, `applications/${idxData.applicationId}`);
          unsubRecord = onValue(appRef, (snap) => {
            if (snap.exists()) {
              setApplication({ applicationId: idxData.applicationId, ...snap.val() });
            }
            setAppLoading(false);
          });
        } else {
          const allSnap = await get(ref(db, 'applications'));
          const allVal = allSnap.val() || {};
          const matchEntry = Object.entries(allVal).find(
            ([, item]) => item.email?.toLowerCase() === user.email.toLowerCase()
          );
          if (matchEntry) {
            const [appId] = matchEntry;
            unsubRecord = onValue(ref(db, `applications/${appId}`), (snap) => {
              if (snap.exists()) {
                setApplication({ applicationId: appId, ...snap.val() });
              }
              setAppLoading(false);
            });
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
      } else if (
        code.includes('PERMISSION_DENIED') ||
        code.includes('permission_denied') ||
        code.includes('network-request-failed') ||
        code.includes('unavailable')
      ) {
        setAuthError(MSG_TEMPORARY_ISSUE);
      } else {
        setAuthError(MSG_TEMPORARY_ISSUE);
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

      const idxData = idxSnap.val();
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
        setAuthError(MSG_TEMPORARY_ISSUE);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Direct camera-only capture upload
  const handleCameraCapture = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !application?.applicationId) return;
    setPhotoMessage('');
    setPhotoUploading(true);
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
      if (!res.ok || !data.secure_url) {
        throw new Error(data?.error?.message || MSG_TEMPORARY_ISSUE);
      }

      await update(ref(db, `applications/${application.applicationId}`), {
        profilePhotoUrl: data.secure_url,
        profilePhotoUpdatedAt: Date.now(),
      });
      setPhotoMessage('Live camera profile photo updated.');
    } catch {
      setPhotoMessage(MSG_TEMPORARY_ISSUE);
    } finally {
      setPhotoUploading(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  if (authLoading) {
    return (
      <div className="py-20 text-center text-lg font-semibold text-slate-700">
        Loading Applicant Portal...
      </div>
    );
  }

  // AUTH VIEW (Register after Application OR Sign In)
  if (!user) {
    return (
      <div className="py-12 sm:py-16">
        <div className="max-w-xl mx-auto px-4 sm:px-6">
          {setupBanner && (
            <div className="mb-6 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1 shadow-sm">
              <p className="text-lg font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Application Submitted Successfully!</span>
              </p>
              <p className="text-base text-emerald-800">
                Create your Applicant Portal password below using <strong>{email}</strong> to track your status, updates, and Certificate of Sponsorship (CoS) fee details.
              </p>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-slate-200 p-7 sm:p-10 shadow-xl space-y-6">
            <div className="space-y-2">
              <span className="inline-block px-3.5 py-1 rounded-full bg-blue-100 text-blue-900 text-sm font-bold">
                Elderlycare UK Applicant Portal
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                {mode === 'register' ? 'Create Your Portal Account' : 'Sign In to Your Portal'}
              </h1>
              <p className="text-base text-slate-600">
                {mode === 'register'
                  ? 'Portal registration is available after submitting a job application and must use your application email address.'
                  : 'Access your personal dashboard, application status, notifications, and CoS fee details.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError('');
                }}
                className={`py-2.5 rounded-lg text-base font-bold transition ${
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
                className={`py-2.5 rounded-lg text-base font-bold transition ${
                  mode === 'register' ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>

            {authError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-base text-red-800 font-medium space-y-2">
                <p>{authError}</p>
                {authError === MSG_NO_APPLICATION && (
                  <Link
                    href="/apply"
                    className="inline-flex items-center gap-1.5 text-blue-800 font-bold underline"
                  >
                    <span>Go to Job Application</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            )}

            <form
              onSubmit={mode === 'register' ? handleRegister : handleLogin}
              className="space-y-5"
            >
              <div>
                <label className="block text-base font-bold text-slate-900 mb-2">
                  Application Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={setupBanner && Boolean(email)}
                  placeholder="Enter the email used in your application"
                  className={`w-full px-4 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                    setupBanner && email ? 'bg-slate-100 font-semibold' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-slate-900 mb-2">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-4 pr-12 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-base font-bold text-slate-900 mb-2">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-4 pr-12 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800"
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
                className="w-full py-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold shadow-md disabled:opacity-60 transition flex items-center justify-center gap-2"
              >
                {authSubmitting && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>
                  {mode === 'register' ? 'Complete Portal Registration' : 'Sign In to Dashboard'}
                </span>
              </button>
            </form>

            {mode === 'register' && !setupBanner && (
              <div className="pt-4 border-t border-slate-200 text-center">
                <p className="text-base text-slate-600">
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

  // AUTHENTICATED APPLICANT DASHBOARD
  return (
    <div className="py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-blue-950 text-white rounded-3xl p-7 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-2xl bg-blue-800 border-2 border-blue-400/50 overflow-hidden flex items-center justify-center shrink-0">
              {application?.profilePhotoUrl ? (
                <img
                  src={application.profilePhotoUrl}
                  alt="Applicant Profile"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-8 h-8 text-blue-200" />
              )}
            </div>
            <div>
              <span className="text-sm font-bold uppercase tracking-wider text-blue-300">
                Verified Applicant Dashboard
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-0.5">
                {application?.fullName || user.email}
              </h1>
              <p className="text-base text-blue-200">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base font-bold transition self-start md:self-auto"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign Out</span>
          </button>
        </div>

        {appLoading ? (
          <div className="bg-white rounded-2xl p-10 text-center text-lg font-semibold text-slate-600 border border-slate-200">
            Synchronising your application records...
          </div>
        ) : !application ? (
          <div className="bg-white rounded-2xl p-10 text-center space-y-4 border border-slate-200">
            <p className="text-xl font-bold text-slate-900">
              No application record linked to {user.email} yet.
            </p>
            <Link
              href="/apply"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-700 text-white text-base font-bold"
            >
              <span>Complete Job Application</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-8">
              <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-extrabold text-slate-950 flex items-center gap-2.5">
                    <Clock className="w-6 h-6 text-blue-700" />
                    <span>Application Status</span>
                  </h2>
                  <span className="text-sm font-mono font-bold text-slate-500">
                    ID: {application.applicationId?.slice(-8).toUpperCase()}
                  </span>
                </div>

                <div className="p-5 rounded-2xl bg-blue-50 border border-blue-200 space-y-2">
                  <p className="text-sm font-bold uppercase tracking-wider text-blue-700">
                    Current Stage
                  </p>
                  <p className="text-xl sm:text-2xl font-extrabold text-blue-950">
                    {application.status}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-amber-600" />
                    <span>Official Updates &amp; Recruitment Desk Notice</span>
                  </p>
                  <p className="text-base text-slate-700 leading-relaxed">
                    {application.adminNote ||
                      'Your file is active with the Elderlycare UK Recruitment Desk.'}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-3xl border-2 border-blue-700/20 p-7 shadow-md space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-sm font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Sponsorship Compliance Requirement</span>
                    </span>
                    <h2 className="text-2xl font-extrabold text-slate-950 mt-2">
                      Certificate of Sponsorship (CoS) Processing Fee
                    </h2>
                  </div>
                  <div className="text-left sm:text-right bg-blue-950 text-white px-5 py-3 rounded-2xl">
                    <p className="text-xs uppercase tracking-wider text-blue-200 font-bold">
                      Standard Fee
                    </p>
                    <p className="text-3xl font-extrabold">£120</p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 text-base">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-sm text-slate-500 font-semibold">Applicant Reference</p>
                    <p className="font-bold text-slate-900">{application.fullName}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-sm text-slate-500 font-semibold">Payment Status</p>
                    <p className="font-bold text-amber-700">
                      {application.cosFeeStatus || 'Pending Payment (£120)'}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-sm text-slate-500 font-semibold">Assigned Role</p>
                    <p className="font-bold text-slate-900">{application.role}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-sm text-slate-500 font-semibold">Sponsoring Organisation</p>
                    <p className="font-bold text-slate-900">Elderlycare UK (Manchester)</p>
                  </div>
                </div>

                <p className="text-base text-slate-700 leading-relaxed">
                  The <strong>£120 Certificate of Sponsorship (CoS) Processing Fee</strong> covers administrative sponsorship allocation and UKVI compliance verification for your application.
                </p>

                {paymentNotice && (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-base text-blue-950 font-medium">
                    {paymentNotice}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setPaymentNotice(
                      'The Elderlycare UK Payment Gateway is currently being finalised for your region. Please message 24/7 Live Support if you need immediate payment instructions.'
                    )
                  }
                  className="w-full py-4 px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-lg font-bold shadow-md transition flex items-center justify-center gap-2.5"
                >
                  <CreditCard className="w-5 h-5" />
                  <span>Proceed to CoS Processing Fee (£120)</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-8">
              <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm space-y-5">
                <h2 className="text-xl font-extrabold text-slate-950">
                  Applicant Identity Photo
                </h2>

                <div className="flex flex-col items-center text-center space-y-4">
                  <div className="w-36 h-36 rounded-2xl bg-slate-100 border-2 border-blue-200 overflow-hidden flex items-center justify-center">
                    {application.profilePhotoUrl ? (
                      <img
                        src={application.profilePhotoUrl}
                        alt="Applicant live capture"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-12 h-12 text-slate-400" />
                    )}
                  </div>

                  <p className="text-base text-slate-700">
                    Capture a live photograph directly using your device camera for identity verification.
                  </p>

                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    onChange={handleCameraCapture}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={photoUploading}
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full py-3.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-bold transition flex items-center justify-center gap-2"
                  >
                    {photoUploading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Uploading Camera Photo...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5" />
                        <span>Take Live Profile Photo (Camera Only)</span>
                      </>
                    )}
                  </button>

                  {photoMessage && (
                    <p className="text-sm font-semibold text-blue-800">{photoMessage}</p>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm space-y-4">
                <h2 className="text-xl font-extrabold text-slate-950">
                  Submitted Personal Details
                </h2>
                <dl className="space-y-3 text-base">
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Full Name (Passport)</dt>
                    <dd className="font-bold text-slate-900">{application.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Email Address</dt>
                    <dd className="font-bold text-slate-900">{application.email}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Phone / WhatsApp</dt>
                    <dd className="font-bold text-slate-900">{application.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Nationality / Residence</dt>
                    <dd className="font-bold text-slate-900">{application.nationality}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Employment Status</dt>
                    <dd className="font-bold text-slate-900">{application.employmentStatus}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500 font-semibold">Applied Position</dt>
                    <dd className="font-bold text-slate-900">{application.role}</dd>
                  </div>
                </dl>
              </div>

              <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm space-y-4">
                <h2 className="text-xl font-extrabold text-slate-950">
                  Submitted Documents
                </h2>
                <div className="space-y-3">
                  {application.passportUrl && (
                    <a
                      href={application.passportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-base font-bold text-blue-900 transition"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="w-5 h-5 text-blue-700" />
                        <span>International Passport</span>
                      </span>
                      <span className="text-sm underline">Open</span>
                    </a>
                  )}
                  {application.cvUrl && (
                    <a
                      href={application.cvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-base font-bold text-blue-900 transition"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="w-5 h-5 text-blue-700" />
                        <span>Curriculum Vitae (CV)</span>
                      </span>
                      <span className="text-sm underline">Open</span>
                    </a>
                  )}
                  {application.qualificationUrl && (
                    <a
                      href={application.qualificationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50 text-base font-bold text-blue-900 transition"
                    >
                      <span className="flex items-center gap-2.5">
                        <FileText className="w-5 h-5 text-blue-700" />
                        <span>Care / Nursing Certificate</span>
                      </span>
                      <span className="text-sm underline">Open</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PortalPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-lg">Loading portal...</div>}>
      <PortalContent />
    </Suspense>
  );
}
