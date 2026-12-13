'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, onValue, update, push, set } from 'firebase/database';
import { db } from '@/lib/firebase';
import {
  CreditCard,
  Wallet,
  Users,
  MessageSquare,
  LayoutGrid,
  CheckCircle2,
  XCircle,
  Send,
} from 'lucide-react';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'crypto', label: 'Crypto', icon: Wallet },
  { id: 'applicants', label: 'Applicants', icon: Users },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('card');
  const [cardPayments, setCardPayments] = useState([]);
  const [applications, setApplications] = useState([]);
  const [chatThreads, setChatThreads] = useState([]);
  const [selectedThreadKey, setSelectedThreadKey] = useState('');
  const [threadMessages, setThreadMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [busyActionId, setBusyActionId] = useState('');
  const chatBoxRef = useRef(null);

  // Real-time Card Payments listener (no refresh required)
  useEffect(() => {
    const payRef = ref(db, 'cardPayments');
    const unsub = onValue(payRef, (snap) => {
      const val = snap.val() || {};
      const rows = Object.entries(val)
        .map(([id, item]) => ({ id, ...item }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setCardPayments(rows);
    });
    return () => unsub();
  }, []);

  // Real-time Applicants listener
  useEffect(() => {
    const appsRef = ref(db, 'applications');
    const unsub = onValue(appsRef, (snap) => {
      const val = snap.val() || {};
      const rows = Object.entries(val).map(([id, item]) => ({ id, ...item }));
      setApplications(rows);
    });
    return () => unsub();
  }, []);

  // Real-time Chat Threads listener
  useEffect(() => {
    const chatsRef = ref(db, 'supportChats');
    const unsub = onValue(chatsRef, (snap) => {
      const val = snap.val() || {};
      const threads = Object.entries(val)
        .map(([key, thread]) => ({
          threadKey: key,
          ...(thread.meta || {}),
          messagesCount: Object.keys(thread.messages || {}).length,
        }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setChatThreads(threads);
      if (!selectedThreadKey && threads.length > 0) {
        setSelectedThreadKey(threads[0].threadKey);
      }
    });
    return () => unsub();
  }, [selectedThreadKey]);

  // Real-time Messages for selected chat thread + auto-scroll
  useEffect(() => {
    if (!selectedThreadKey) {
      setThreadMessages([]);
      return;
    }
    const msgsRef = ref(db, `supportChats/${selectedThreadKey}/messages`);
    const unsub = onValue(msgsRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .map(([id, item]) => ({ id, ...item }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setThreadMessages(list);
    });
    return () => unsub();
  }, [selectedThreadKey]);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [threadMessages, activeTab]);

  const handleAdminCardDecision = async (payment, action, message = '') => {
    const id = payment.id || payment.paymentId;
    if (!id) return;
    setBusyActionId(`${id}_${action}`);

    try {
      await update(ref(db, `cardPayments/${id}`), {
        adminAction: action,
        adminMessage: message,
        adminUpdatedAt: Date.now(),
      });

      if (payment.applicantEmail) {
        await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: payment.applicantEmail,
            subject: `Elderlycare UK – €120 Card Status: ${action.toUpperCase()}`,
            text:
              message ||
              `Hello ${payment.cardholderName || 'Applicant'}, your €120 card payment status is now: ${action}.`,
            eventType: 'applicant_card_decision',
            meta: { paymentId: id, action, amount: '€120' },
          }),
        }).catch(() => {});
      }
    } finally {
      setBusyActionId('');
    }
  };

  const handleAdminChatReply = async (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !selectedThreadKey) return;

    const msgRef = push(ref(db, `supportChats/${selectedThreadKey}/messages`));
    await set(msgRef, {
      sender: 'admin',
      senderName: 'Support',
      text: trimmed,
      createdAt: Date.now(),
    });

    await update(ref(db, `supportChats/${selectedThreadKey}/meta`), {
      lastMessage: trimmed,
      updatedAt: Date.now(),
    });

    setReplyText('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <header className="bg-blue-950 text-white border-b border-blue-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">Admin Console</h1>
            <p className="text-xs text-blue-200">Live updates active · No refresh needed</p>
          </div>

          <nav className="flex flex-wrap items-center gap-2">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-bold transition ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-blue-900/80 text-blue-100 hover:bg-blue-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {/* OVERVIEW PAGE */}
        {activeTab === 'overview' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Card Submissions</p>
              <p className="text-3xl font-black text-slate-950 mt-1">{cardPayments.length}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Applicants</p>
              <p className="text-3xl font-black text-slate-950 mt-1">{applications.length}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">Chat Threads</p>
              <p className="text-3xl font-black text-slate-950 mt-1">{chatThreads.length}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-500">CoS Fee</p>
              <p className="text-3xl font-black text-blue-900 mt-1">€120</p>
            </div>
          </div>
        )}

        {/* CARD PAGE: Full Card Details, 6-Digit Verification Code & Admin Action Buttons */}
        {activeTab === 'card' && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">Card Payments (€120)</h2>

            {cardPayments.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                No card submissions yet.
              </div>
            ) : (
              <div className="grid gap-4">
                {cardPayments.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <p className="text-base font-extrabold text-slate-950">
                          {item.cardholderName || 'Applicant'}
                        </p>
                        <p className="text-xs text-slate-600">{item.applicantEmail || '—'}</p>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-900 uppercase">
                        Status: {item.adminAction || 'pending'}
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Brand</span>
                        <span className="font-bold">{item.brand || '—'}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Card Number</span>
                        <span className="font-mono font-bold">{item.cardNumber || '—'}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Expiry / CVV</span>
                        <span className="font-mono font-bold">
                          {item.expiry || '—'} / {item.cvv || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">
                          6-Digit Verification
                        </span>
                        <span className="font-mono text-base font-black text-blue-800">
                          {item.verificationCode || 'Waiting...'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Amount</span>
                        <span className="font-extrabold">{item.amount || '€120'}</span>
                      </div>
                    </div>

                    {/* Working Admin Action Buttons */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_approved`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'approved',
                            'Your €120 CoS processing fee has been approved.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_otp_failed`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'otp_failed',
                            'Invalid 6-digit verification code. Please enter the correct code.'
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold"
                      >
                        Invalid Code
                      </button>

                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_insufficient_funds`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'insufficient_funds',
                            'Card declined due to insufficient funds. Try another card or Crypto.'
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold"
                      >
                        Insufficient Funds
                      </button>

                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_invalid_card`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'invalid_card',
                            'Invalid card details. Please check your card and try again.'
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                      >
                        Invalid Card
                      </button>

                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_declined`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'declined',
                            'Transaction declined by bank. Try another card or Crypto.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-extrabold"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CRYPTO PAGE */}
        {activeTab === 'crypto' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">Crypto Wallets (€120)</h2>
            <div className="space-y-3 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-blue-950">BTC (Bitcoin)</p>
                <p className="font-mono text-xs mt-1 break-all">16GZmP9ybu1m1wYvzG5D4Q6aCrxn3ebYgU</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-blue-950">USDT (TRC20)</p>
                <p className="font-mono text-xs mt-1 break-all">TJKxnXkwhH8fC9qY9g8YXvCoHSqyZ1oR12</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-blue-950">USDT (BEP20)</p>
                <p className="font-mono text-xs mt-1 break-all">
                  0x4f8179631d4af8e05ae09b1182813ee65d421918
                </p>
              </div>
            </div>
          </div>
        )}

        {/* APPLICANTS PAGE */}
        {activeTab === 'applicants' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">Applicant Details</h2>
            <div className="divide-y divide-slate-100">
              {applications.map((app) => (
                <div key={app.id} className="py-3.5 flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <p className="font-extrabold text-slate-950">{app.fullName || 'Applicant'}</p>
                    <p className="text-slate-600">{app.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-blue-900">{app.role || 'Care Role'}</p>
                    <p className="text-xs text-slate-500">{app.nationality || ''}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LIVE SUPPORT CHAT PAGE */}
        {activeTab === 'chat' && (
          <div className="grid md:grid-cols-12 gap-5 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="md:col-span-4 space-y-2 border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-4">
              <h2 className="text-base font-extrabold text-slate-950 mb-2">Conversations</h2>
              {chatThreads.length === 0 ? (
                <p className="text-xs text-slate-500">No support chats yet.</p>
              ) : (
                chatThreads.map((t) => (
                  <button
                    key={t.threadKey}
                    type="button"
                    onClick={() => setSelectedThreadKey(t.threadKey)}
                    className={`w-full p-3 rounded-xl text-left border transition ${
                      selectedThreadKey === t.threadKey
                        ? 'bg-blue-50 border-blue-600'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-950 truncate">
                      {t.applicantName || t.applicantEmail || t.threadKey}
                    </p>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{t.lastMessage || ''}</p>
                  </button>
                ))
              )}
            </div>

            <div className="md:col-span-8 flex flex-col h-96">
              <div ref={chatBoxRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-slate-50 rounded-xl">
                {threadMessages.map((m) => {
                  const isAdmin = m.sender === 'admin';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isAdmin ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3.5 py-2 rounded-2xl text-sm ${
                          isAdmin
                            ? 'bg-blue-950 text-white'
                            : 'bg-white text-slate-900 border border-slate-200'
                        }`}
                      >
                        <p className="text-[11px] font-bold opacity-75 mb-0.5">
                          {isAdmin ? 'Admin' : m.senderName || 'Applicant'}
                        </p>
                        <p>{m.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAdminChatReply} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
