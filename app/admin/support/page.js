'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ref, onValue, push, update } from 'firebase/database';
import { db } from '@/lib/firebase';
import { ArrowLeft } from 'lucide-react';

export default function AdminLiveSupportPage() {
  const [category, setCategory] = useState('visitors');
  const [threadMap, setThreadMap] = useState({});
  const [chatMap, setChatMap] = useState({});
  const [applicantEmails, setApplicantEmails] = useState(new Set());
  const [activeThreadId, setActiveThreadId] = useState('');
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    const unsubApps = onValue(ref(db, 'applications'), (snap) => {
      const val = snap.val() || {};
      const emails = new Set(
        Object.values(val)
          .map((item) => (item?.email || '').trim().toLowerCase())
          .filter(Boolean)
      );
      setApplicantEmails(emails);
    });

    const unsubThreads = onValue(ref(db, 'supportThreads'), (snap) => {
      setThreadMap(snap.val() || {});
    });

    const unsubChats = onValue(ref(db, 'chats'), (snap) => {
      setChatMap(snap.val() || {});
    });

    return () => {
      unsubApps();
      unsubThreads();
      unsubChats();
    };
  }, []);

  // Merge both supportThreads and raw chats so no conversation is ever missed
  const allThreadIds = Array.from(
    new Set([...Object.keys(threadMap), ...Object.keys(chatMap)])
  );

  const mergedThreads = allThreadIds
    .map((id) => {
      const meta = threadMap[id] || {};
      const msgsObj = chatMap[id]?.messages || {};
      const msgsList = Object.entries(msgsObj)
        .map(([msgId, m]) => ({ id: msgId, ...m }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const lastMsg = msgsList[msgsList.length - 1];
      const inferredEmail =
        meta.visitorEmail ||
        msgsList.find((m) => m.senderEmail)?.senderEmail ||
        '';

      return {
        threadId: id,
        visitorLabel: meta.visitorLabel || inferredEmail || `Visitor (${id.slice(-6)})`,
        visitorEmail: inferredEmail,
        agentName: meta.agentName || lastMsg?.agentName || 'Agent',
        agentPhoto: meta.agentPhoto || '/Elderlycarevid/Elizabeth.jpg',
        lastMessage: meta.lastMessage || lastMsg?.text || 'New conversation',
        updatedAt: meta.updatedAt || lastMsg?.createdAt || 0,
        messages: msgsList,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const filteredThreads = mergedThreads.filter((t) => {
    const email = (t.visitorEmail || '').trim().toLowerCase();
    const isApplicant =
      Boolean(email && applicantEmails.has(email)) || t.threadId.startsWith('user_');
    return category === 'applicants' ? isApplicant : !isApplicant;
  });

  const activeThread = mergedThreads.find((t) => t.threadId === activeThreadId) || null;

  const handleSendReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || !activeThreadId) return;
    setReplyText('');

    await push(ref(db, `chats/${activeThreadId}/messages`), {
      sender: 'admin',
      agentName: activeThread?.agentName || 'Support Desk',
      agentPhoto: activeThread?.agentPhoto || '/Elderlycarevid/Elizabeth.jpg',
      text,
      createdAt: Date.now(),
    });
    await update(ref(db, `supportThreads/${activeThreadId}`), {
      lastMessage: text,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-3">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-950">Live Support</h1>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold hover:bg-slate-50 transition whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back</span>
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2 max-w-sm">
          <button
            type="button"
            onClick={() => {
              setCategory('visitors');
              setActiveThreadId('');
            }}
            className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              category === 'visitors'
                ? 'bg-blue-950 text-white'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Visitors
          </button>
          <button
            type="button"
            onClick={() => {
              setCategory('applicants');
              setActiveThreadId('');
            }}
            className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition whitespace-nowrap ${
              category === 'applicants'
                ? 'bg-blue-950 text-white'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Applicants
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-2 max-h-[440px] overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No {category} conversations yet.
              </p>
            ) : (
              filteredThreads.map((t) => (
                <button
                  key={t.threadId}
                  type="button"
                  onClick={() => setActiveThreadId(t.threadId)}
                  className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                    activeThreadId === t.threadId
                      ? 'bg-blue-50 border-blue-400'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {t.visitorLabel}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{t.lastMessage}</p>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                    {t.agentName}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                {activeThread
                  ? `${activeThread.visitorLabel} · ${activeThread.agentName}`
                  : 'Select a conversation'}
              </h2>
            </div>

            <div className="p-4 space-y-2.5 overflow-y-auto max-h-[360px] min-h-[220px]">
              {(activeThread?.messages || []).map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl text-xs sm:text-sm max-w-[85%] ${
                    m.sender === 'admin'
                      ? 'ml-auto bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-900'
                  }`}
                >
                  <p className="text-[11px] font-bold opacity-80 mb-0.5">
                    {m.sender === 'admin'
                      ? m.agentName || 'Admin'
                      : m.senderEmail || 'Visitor'}
                  </p>
                  <p>{m.text}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendReply}
              className="p-3 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={!activeThreadId}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
