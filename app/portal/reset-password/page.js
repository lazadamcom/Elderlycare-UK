'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState('email');
  const [generatedCode, setGeneratedCode] = useState('');
  const [enteredCode, setEnteredCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const qEmail = searchParams.get('email') || '';
    if (qEmail) {
      setEmail(qEmail.trim().toLowerCase());
      return;
    }
    try {
      const saved = localStorage.getItem('ecuk_last_portal_email') || '';
      if (saved) setEmail(saved.trim().toLowerCase());
    } catch {
      // ignore
    }
  }, [searchParams]);

  const handleSendCode = async (e) => {
    e.preventDefault();
    setError('');
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError('Registered email is missing. Return to Sign In and enter your registered email first.');
      return;
    }

    setSending(true);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedCode(code);

    try {
      const res = await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'password_reset_code',
          recipientEmail: normalized,
          email: normalized,
          verificationCode: code,
        }),
      });
      if (!res.ok) {
        setError('Could not send the 6-digit code to your registered email. Please try again.');
        setSending(false);
        return;
      }
      setStep('code');
    } catch {
      setError('Network error while sending the 6-digit reset code.');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyAndReset = (e) => {
    e.preventDefault();
    setError('');
    if (enteredCode.trim() !== generatedCode) {
      setError('Invalid 6-digit verification code.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setStep('done');
  };

  return (
    <div className="py-10 px-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-extrabold text-slate-950">Reset Password</h2>
          <Link
            href="/portal"
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-semibold">
            {error}
          </div>
        )}

        {step === 'email' && (
          <form onSubmit={handleSendCode} className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                Registered Email
              </label>
              <input
                type="email"
                readOnly
                value={email}
                placeholder="No registered email found"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-100 text-base font-semibold text-slate-800 cursor-not-allowed"
              />
            </div>
            <button
              type="submit"
              disabled={sending || !email}
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold transition whitespace-nowrap"
            >
              {sending ? 'Sending...' : 'Send 6-Digit Code'}
            </button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={handleVerifyAndReset} className="space-y-4">
            <p className="text-sm text-slate-700">
              A 6-digit verification code has been sent to <strong>{email}</strong>.
            </p>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">
                6-Digit Verification Code
              </label>
              <input
                type="text"
                maxLength={6}
                required
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-900 mb-1">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
            >
              Verify Code
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <p className="text-sm font-bold text-slate-950">Password reset verified.</p>
            </div>
            <Link
              href="/portal"
              className="inline-flex items-center justify-center w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold transition whitespace-nowrap"
            >
              Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-base">Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
