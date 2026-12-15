'use client';

import { useState, useEffect } from 'react';
import { ref, onValue, set, push, update } from 'firebase/database';
import { db } from '@/lib/firebase';
import { Radio, Send, Square, Users } from 'lucide-react';

function sanitizeRoomKey(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

export default function InterviewerConsolePage() {
  const [targetKeyInput, setTargetKeyInput] = useState('');
  const [rooms, setRooms] = useState({});
  const [questionInput, setQuestionInput] = useState('');
  const [interviewerName, setInterviewerName] = useState('Clara Bennett');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const unsub = onValue(ref(db, 'liveInterviews'), (snap) => {
      setRooms(snap.val() || {});
    });
    return () => unsub();
  }, []);

  const roomEntries = Object.entries(rooms);
  const activeKey = sanitizeRoomKey(targetKeyInput) || roomEntries[0]?.[0] || '';
  const activeRoom = activeKey ? rooms[activeKey] || {} : {};
  const messages = activeRoom.messages
    ? Object.entries(activeRoom.messages)
        .map(([id, m]) => ({ id, ...m }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    : [];

  const handleStartInterview = async () => {
    if (!activeKey) return;
    await update(ref(db, `liveInterviews/${activeKey}`), {
      status: 'live',
      interviewerName: interviewerName.trim() || 'Clara Bennett',
      interviewerTitle: 'Senior Recruitment Officer · Elderlycare UK',
      startedAt: Date.now(),
      endedAt: null,
    });
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    const q = questionInput.trim();
    if (!activeKey || !q || sending) return;

    setSending(true);
    try {
      const qId = `q_${Date.now()}`;
      await update(ref(db, `liveInterviews/${activeKey}`), {
        status: 'live',
        interviewerName: interviewerName.trim() || 'Clara Bennett',
        currentQuestion: q,
        questionId: qId,
        questionAskedAt: Date.now(),
      });

      const msgRef = push(ref(db, `liveInterviews/${activeKey}/messages`));
      await set(msgRef, {
        sender: 'interviewer',
        senderName: `${interviewerName.trim() || 'Clara Bennett'} (Elderlycare UK)`,
        text: q,
        createdAt: Date.now(),
      });

      setQuestionInput('');
    } finally {
      setSending(false);
    }
  };

  const handleEndInterview = async () => {
    if (!activeKey) return;
    await update(ref(db, `liveInterviews/${activeKey}`), {
      status: 'ended',
      endedAt: Date.now(),
    });
  };

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
              Elderlycare UK Live Interview Console
            </h1>
            <p className="text-sm text-slate-600">
              Ask live questions (spoken in UK voice to applicant) and end when finished.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-900 text-xs font-extrabold">
            <Users className="w-4 h-4" />
            <span>{roomEntries.length} Rooms</span>
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Applicant Email or Application ID
            </label>
            <input
              type="text"
              value={targetKeyInput}
              onChange={(e) => setTargetKeyInput(e.target.value)}
              placeholder={roomEntries[0]?.[0] || 'applicant@email.com'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950"
            />
            {roomEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {roomEntries.map(([k, r]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTargetKeyInput(k)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      activeKey === k
                        ? 'bg-blue-950 text-white border-blue-950'
                        : 'bg-slate-50 text-slate-800 border-slate-300'
                    }`}
                  >
                    {r?.applicantPresence?.name || k} ({r?.status || 'waiting'})
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Interviewer Name
            </label>
            <input
              type="text"
              value={interviewerName}
              onChange={(e) => setInterviewerName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!activeKey}
            onClick={handleStartInterview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold"
          >
            <Radio className="w-4 h-4" />
            <span>Start Live Interview</span>
          </button>

          <button
            type="button"
            disabled={!activeKey}
            onClick={handleEndInterview}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold"
          >
            <Square className="w-4 h-4" />
            <span>End Interview</span>
          </button>

          <span className="text-xs font-extrabold uppercase px-2.5 py-1 rounded bg-slate-100 text-slate-800">
            Status: {activeRoom.status || 'waiting'}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 max-h-72 overflow-y-auto space-y-2.5">
          {messages.length === 0 ? (
            <p className="text-xs text-slate-500">No live messages yet.</p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`p-3 rounded-xl text-sm ${
                  m.sender === 'interviewer'
                    ? 'bg-blue-950 text-white'
                    : 'bg-white text-slate-900 border border-slate-200'
                }`}
              >
                <p className="text-[11px] font-bold opacity-75 mb-0.5">{m.senderName}</p>
                <p>{m.text}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAskQuestion} className="flex items-center gap-2">
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder="Type a live interview question for the applicant..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950"
          />
          <button
            type="submit"
            disabled={!activeKey || !questionInput.trim() || sending}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-bold"
          >
            <Send className="w-4 h-4" />
            <span>Ask Live</span>
          </button>
        </form>
      </div>
    </div>
  );
}
