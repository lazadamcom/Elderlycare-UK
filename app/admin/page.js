'use client';

import { useState, useEffect } from 'react';
import { ref, onValue, update, push, set } from 'firebase/database';
import { db, formatFirebaseError } from '@/lib/firebase';
import {
  Eye,
  EyeOff,
  FileText,
  CheckCircle2,
  XCircle,
  Clock,
  Award,
  Send,
  ShieldCheck,
  UserCheck,
  MessageSquare,
} from 'lucide-react';

const ADMIN_PASSCODE = process.env.NEXT_PUBLIC_ADMIN_PASSCODE || 'Elderlycare2026';

const ADMIN_DECISIONS = [
  {
    label: 'Approve Application & Issue CoS Stage',
    status: 'Approved – Proceed to CoS Processing (£120)',
    cosFeeStatus: 'Action Required – £120 Due',
    note: 'Congratulations! Your application and credentials have been approved by Elderlycare UK. Please complete the £120 Certificate of Sponsorship (CoS) Processing Fee in your portal to initiate sponsorship issuance.',
    style: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    icon: CheckCircle2,
  },
  {
    label: 'Shortlist for Clinical Interview',
    status: 'Shortlisted – Clinical Interview Stage',
    cosFeeStatus: 'Pending Interview / CoS Stage (£120)',
    note: 'Your application has been shortlisted by our Senior Nursing Panel. Our recruitment coordinator will contact you shortly with your interview schedule.',
    style: 'bg-blue-700 hover:bg-blue-800 text-white',
    icon: UserCheck,
  },
  {
    label: 'Confirm CoS Fee Paid & Issue Sponsorship',
    status: 'CoS Fee Verified – Certificate of Sponsorship Issued',
    cosFeeStatus: 'Paid & Verified (£120)',
    note: 'Your £120 Certificate of Sponsorship (CoS) Processing Fee has been verified. Your official sponsorship documents are being finalised.',
    style: 'bg-indigo-700 hover:bg-indigo-800 text-white',
    icon: Award,
  },
  {
    label: 'Request Additional Documents',
    status: 'Action Required – Additional Documentation Needed',
    cosFeeStatus: 'Pending Document Verification',
    note: 'Please contact our 24/7 Support Chat to attach a clearer scan of your passport or nursing/care qualification.',
    style: 'bg-amber-600 hover:bg-amber-700 text-white',
    icon: Clock,
  },
  {
    label: 'Decline Application',
    status: 'Application Unsuccessful',
    cosFeeStatus: 'Not Applicable',
    note: 'Thank you for applying to Elderlycare UK. After careful review, we are unable to progress your application at this time.',
    style: 'bg-red-600 hover:bg-red-700 text-white',
    icon: XCircle,
  },
];

export default function AdminDashboardPage() {
  const [unlocked, setUnlocked] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState('applications'); // 'applications' | 'chats'
  const [applications, setApplications] = useState([]);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');

  // Live Chat Admin State
  const [chatSessions, setChatSessions] = useState([]);
  const [activeChatId, setActiveChatId] = useState('');
  const [activeMessages, setActiveMessages] = useState([]);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (!unlocked) return;

    const unsubApps = onValue(ref(db, 'applications'), (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .map(([id, item]) => ({ applicationId: id, ...item }))
        .sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      setApplications(list);
      if (!selectedAppId && list.length > 0) {
        setSelectedAppId(list[0].applicationId);
      }
    });

    const unsubChats = onValue(ref(db, 'chats'), (snap) => {
      const val = snap.val() || {};
      const sessions = Object.entries(val)
        .map(([sid, data]) => ({
          sessionId: sid,
          meta: data.meta || { sessionId: sid, visitorLabel: sid },
          messages: data.messages
            ? Object.entries(data.messages)
                .map(([mid, m]) => ({ id: mid, ...m }))
                .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
            : [],
        }))
        .sort((a, b) => (b.meta?.updatedAt || 0) - (a.meta?.updatedAt || 0));
      setChatSessions(sessions);
      if (!activeChatId && sessions.length > 0) {
        setActiveChatId(sessions[0].sessionId);
      }
    });

    return () => {
      unsubApps();
      unsubChats();
    };
  }, [unlocked, selectedAppId, activeChatId]);

  useEffect(() => {
    const found = chatSessions.find((s) => s.sessionId === activeChatId);
    setActiveMessages(found?.messages || []);
  }, [chatSessions, activeChatId]);

  const handleUnlock = (e) => {
    e.preventDefault();
    if (passcode === ADMIN_PASSCODE) {
      setUnlocked(true);
      setAuthError('');
    } else {
      setAuthError('Invalid Admin Review Desk passcode.');
    }
  };

  const applyDecision = async (appId, decision) => {
    setActionFeedback('');
    try {
      await update(ref(db, `applications/${appId}`), {
        status: decision.status,
        cosFeeStatus: decision.cosFeeStatus,
        adminNote: decision.note,
        lastUpdatedByAdminAt: Date.now(),
      });
      setActionFeedback(`Updated applicant portal status to: "${decision.status}"`);
    } catch (err) {
      setActionFeedback(formatFirebaseError(err));
    }
  };

  const handleAdminReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activeChatId) return;
    const msg = replyText.trim();
    setReplyText('');
    const now = Date.now();
    await push(ref(db, `chats/${activeChatId}/messages`), {
      sender: 'admin',
      text: msg,
      createdAt: now,
    });
    await set(ref(db, `chats/${activeChatId}/meta/updatedAt`), now);
  };

  if (!unlocked) {
    return (
      <div className="py-16 px-4">
        <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-sm font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Review Desk</span>
            </span>
            <h1 className="text-2xl font-extrabold text-slate-950">Administrator Sign In</h1>
            <p className="text-base text-slate-600">
              Enter your Admin Desk passcode to review applications, verify documents, and synchronise applicant portal statuses.
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-base text-red-700 font-medium">
              {authError}
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter Admin Passcode"
                className="w-full pl-4 pr-12 py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((p) => !p)}
                aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
              >
                {showPasscode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            <button
              type="submit"
              className="w-full py-4 rounded-xl bg-blue-800 hover:bg-blue-900 text-white text-lg font-bold transition"
            >
              Access Admin Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  const selectedApp = applications.find((a) => a.applicationId === selectedAppId) || applications[0];

  return (
    <div className="py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-950">
              Elderlycare UK Admin Management Desk
            </h1>
            <p className="text-base text-slate-600">
              Actions taken here immediately update the applicant&apos;s personal portal dashboard.
            </p>
          </div>

          <div className="flex gap-2 bg-white p-1.5 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setTab('applications')}
              className={`px-4 py-2.5 rounded-lg text-base font-bold transition ${
                tab === 'applications' ? 'bg-blue-700 text-white' : 'text-slate-700'
              }`}
            >
              Applications ({applications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('chats')}
              className={`px-4 py-2.5 rounded-lg text-base font-bold transition flex items-center gap-2 ${
                tab === 'chats' ? 'bg-blue-700 text-white' : 'text-slate-700'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Live Support ({chatSessions.length})</span>
            </button>
          </div>
        </div>

        {tab === 'applications' ? (
          <div className="grid lg:grid-cols-12 gap-8">
            {/* Applicant List */}
            <div className="lg:col-span-4 space-y-3">
              {applications.length === 0 ? (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 text-base text-slate-600">
                  No applications submitted yet.
                </div>
              ) : (
                applications.map((app) => {
                  const active = selectedApp?.applicationId === app.applicationId;
                  return (
                    <button
                      key={app.applicationId}
                      type="button"
                      onClick={() => {
                        setSelectedAppId(app.applicationId);
                        setActionFeedback('');
                      }}
                      className={`w-full text-left p-5 rounded-2xl border transition ${
                        active
                          ? 'bg-blue-900 text-white border-blue-900 shadow-md'
                          : 'bg-white text-slate-900 border-slate-200 hover:border-blue-400'
                      }`}
                    >
                      <p className="text-lg font-extrabold">{app.fullName}</p>
                      <p className={`text-sm mt-0.5 ${active ? 'text-blue-200' : 'text-slate-600'}`}>
                        {app.role}
                      </p>
                      <span
                        className={`inline-block mt-2.5 px-3 py-1 rounded-full text-xs font-bold ${
                          active ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-900'
                        }`}
                      >
                        {app.status}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Applicant Details, Documents & Synchronised Action Buttons */}
            <div className="lg:col-span-8">
              {selectedApp && (
                <div className="bg-white rounded-3xl border border-slate-200 p-7 sm:p-9 shadow-sm space-y-7">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                    <div className="flex items-center gap-4">
                      {selectedApp.profilePhotoUrl && (
                        <img
                          src={selectedApp.profilePhotoUrl}
                          alt={selectedApp.fullName}
                          className="w-16 h-16 rounded-2xl object-cover border border-slate-300"
                        />
                      )}
                      <div>
                        <h2 className="text-2xl font-extrabold text-slate-950">
                          {selectedApp.fullName}
                        </h2>
                        <p className="text-base text-slate-600">{selectedApp.email} · {selectedApp.phone}</p>
                      </div>
                    </div>
                    <span className="px-4 py-1.5 rounded-full bg-blue-100 text-blue-950 text-sm font-bold">
                      {selectedApp.status}
                    </span>
                  </div>

                  {/* Full Application Details */}
                  <div className="grid sm:grid-cols-2 gap-4 text-base bg-slate-50 p-5 rounded-2xl border border-slate-200">
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">Position</p>
                      <p className="font-bold text-slate-900">{selectedApp.role}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">Nationality / Residence</p>
                      <p className="font-bold text-slate-900">{selectedApp.nationality}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">CoS Requirement</p>
                      <p className="font-bold text-slate-900">{selectedApp.requiresCoS}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">Care Experience</p>
                      <p className="font-bold text-slate-900">{selectedApp.careExperience}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">English Proficiency</p>
                      <p className="font-bold text-slate-900">{selectedApp.englishProficiency}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">Employment Status</p>
                      <p className="font-bold text-slate-900">{selectedApp.employmentStatus}</p>
                    </div>
                  </div>

                  {/* Submitted Documents */}
                  <div className="space-y-3">
                    <h3 className="text-lg font-extrabold text-slate-950">Uploaded Documents</h3>
                    <div className="grid sm:grid-cols-3 gap-3">
                      {selectedApp.passportUrl && (
                        <a
                          href={selectedApp.passportUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50 flex items-center gap-2.5 text-base font-bold text-blue-900"
                        >
                          <FileText className="w-5 h-5 shrink-0" />
                          <span>View Passport</span>
                        </a>
                      )}
                      {selectedApp.cvUrl && (
                        <a
                          href={selectedApp.cvUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50 flex items-center gap-2.5 text-base font-bold text-blue-900"
                        >
                          <FileText className="w-5 h-5 shrink-0" />
                          <span>View CV / Resume</span>
                        </a>
                      )}
                      {selectedApp.qualificationUrl && (
                        <a
                          href={selectedApp.qualificationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50 flex items-center gap-2.5 text-base font-bold text-blue-900"
                        >
                          <FileText className="w-5 h-5 shrink-0" />
                          <span>View Certificate</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Synchronised Admin Action Buttons */}
                  <div className="space-y-4 pt-4 border-t border-slate-200">
                    <h3 className="text-lg font-extrabold text-slate-950">
                      Administrative Decision Actions (Auto-Syncs to Applicant Portal)
                    </h3>

                    {actionFeedback && (
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-base text-emerald-900 font-semibold">
                        {actionFeedback}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-3">
                      {ADMIN_DECISIONS.map((dec) => {
                        const Icon = dec.icon;
                        return (
                          <button
                            key={dec.label}
                            type="button"
                            onClick={() => applyDecision(selectedApp.applicationId, dec)}
                            className={`px-5 py-3.5 rounded-xl text-base font-bold transition flex items-center gap-2.5 ${dec.style}`}
                          >
                            <Icon className="w-5 h-5 shrink-0" />
                            <span>{dec.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Live Support Chat Admin Panel */
          <div className="grid lg:grid-cols-12 gap-6 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm min-h-[520px]">
            <div className="lg:col-span-4 border-r border-slate-200 p-4 space-y-2 bg-slate-50">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-2">
                Active Visitor Threads
              </p>
              {chatSessions.length === 0 ? (
                <p className="p-3 text-base text-slate-600">No support chats yet.</p>
              ) : (
                chatSessions.map((s) => (
                  <button
                    key={s.sessionId}
                    type="button"
                    onClick={() => setActiveChatId(s.sessionId)}
                    className={`w-full text-left p-4 rounded-xl transition ${
                      activeChatId === s.sessionId
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-900 hover:bg-blue-50'
                    }`}
                  >
                    <p className="font-bold text-base">{s.meta?.visitorLabel || s.sessionId}</p>
                    <p className="text-sm opacity-80 truncate">{s.meta?.lastMessage || ''}</p>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between p-5">
              <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                {activeMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'admin' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[80%] px-4 py-3 rounded-2xl text-base ${
                        m.sender === 'admin'
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-900'
                      }`}
                    >
                      {m.text && <p>{m.text}</p>}
                      {m.fileUrl && (
                        <a
                          href={m.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1.5 underline text-sm font-bold"
                        >
                          <FileText className="w-4 h-4" />
                          <span>{m.fileName || 'View Attachment'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {activeChatId && (
                <form onSubmit={handleAdminReply} className="pt-4 border-t border-slate-200 flex gap-3">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to visitor..."
                    className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-base"
                  />
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
