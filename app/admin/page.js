'use client';

import { useState, useEffect } from 'react';
import { ref, onValue, update, push } from 'firebase/database';
import { db } from '@/lib/firebase';

export default function AdminPage() {
  const [applications, setApplications] = useState([]);
  const [selectedApp, setSelectedApp] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  useEffect(() => {
    const appsRef = ref(db, 'applications');
    const unsub = onValue(appsRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([applicationId, item]) => ({
        applicationId,
        ...item,
      }));
      setApplications(list);
      setSelectedApp((prev) => {
        if (!prev && list.length > 0) return list[0];
        if (prev) {
          const updated = list.find((a) => a.applicationId === prev.applicationId);
          return updated || list[0] || null;
        }
        return null;
      });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selectedApp?.applicationId) {
      setChatMessages([]);
      return;
    }
    const chatRef = ref(db, `chats/${selectedApp.applicationId}/messages`);
    const unsubChat = onValue(chatRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([id, msg]) => ({ id, ...msg }));
      setChatMessages(list);
    });
    return () => unsubChat();
  }, [selectedApp?.applicationId]);

  const handleMarkCosPaid = async (appItem) => {
    if (!appItem?.applicationId) return;
    setStatusNotice('');
    try {
      await update(ref(db, `applications/${appItem.applicationId}`), {
        cosFeeStatus: 'Paid (£120)',
        cosPaidAt: Date.now(),
      });
      setStatusNotice(`Marked CoS fee as Paid (£120) for ${appItem.fullName || appItem.email}.`);
    } catch {
      setStatusNotice('Could not update CoS payment status. Please try again.');
    }
  };

  const handleSendAdminReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || !selectedApp?.applicationId) return;
    setReplyText('');
    try {
      await push(ref(db, `chats/${selectedApp.applicationId}/messages`), {
        sender: 'admin',
        text,
        createdAt: Date.now(),
      });
    } catch {
      setStatusNotice('Could not send reply right now.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-950">
              Elderlycare UK Recruitment Admin Desk
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Notifications routed to breakfilipino@gmail.com
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-900 border border-blue-200">
              Applicants: {applications.length}
            </span>
          </div>
        </div>

        {statusNotice && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-950 font-semibold">
            {statusNotice}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 max-h-[340px] overflow-y-auto">
              <h2 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
                Applicants
              </h2>
              {applications.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No applications found yet.
                </p>
              ) : (
                applications.map((app) => (
                  <button
                    key={app.applicationId}
                    type="button"
                    onClick={() => setSelectedApp(app)}
                    className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                      selectedApp?.applicationId === app.applicationId
                        ? 'bg-blue-50 border-blue-400'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {app.fullName || app.email}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {app.role || 'Care Applicant'}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                      {app.cosFeeStatus || 'Pending'}
                    </span>
                  </button>
                ))
              )}
            </div>

            {selectedApp && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Applicant Details &amp; Actions
                </h3>
                <div className="text-xs space-y-1 text-slate-700">
                  <p>
                    <strong>Name:</strong> {selectedApp.fullName || 'N/A'}
                  </p>
                  <p className="break-all">
                    <strong>Email:</strong> {selectedApp.email || 'N/A'}
                  </p>
                  <p>
                    <strong>Phone:</strong> {selectedApp.phone || 'N/A'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedApp.passportUrl && (
                    <a
                      href={selectedApp.passportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                    >
                      Passport
                    </a>
                  )}
                  {selectedApp.cvUrl && (
                    <a
                      href={selectedApp.cvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800"
                    >
                      CV
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleMarkCosPaid(selectedApp)}
                    className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                  >
                    Mark CoS Paid
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                Applicant Chat — {selectedApp?.fullName || 'Select Applicant'}
              </h2>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto max-h-[380px] min-h-[220px]">
              {chatMessages.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 text-center py-8">
                  No messages in this thread yet.
                </p>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl text-xs sm:text-sm max-w-[85%] ${
                      m.sender === 'admin'
                        ? 'ml-auto bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-900'
                    }`}
                  >
                    <p className="leading-relaxed">{m.text}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendAdminReply}
              className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply to the applicant..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold shrink-0"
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
