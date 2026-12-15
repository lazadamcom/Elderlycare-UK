'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, onValue, set, push, update } from 'firebase/database';
import { db } from '@/lib/firebase';
import {
  Video,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  Send,
  UserCheck,
  Radio,
  CheckCircle2,
} from 'lucide-react';

function sanitizeRoomKey(emailOrId) {
  return String(emailOrId || 'applicant')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

function speakBritish(text, onStart, onEnd) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
    onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices() || [];
  const ukVoice =
    voices.find((v) => /en-GB|en_GB/i.test(v.lang)) ||
    voices.find((v) => /british|uk|daniel|oliver|arthur|hazel|kate|libby|sonia|ryan/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang));

  if (ukVoice) {
    utterance.voice = ukVoice;
    utterance.lang = ukVoice.lang || 'en-GB';
  } else {
    utterance.lang = 'en-GB';
  }

  utterance.rate = 0.96;
  utterance.pitch = 1.02;
  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
}

export default function LiveInterviewRoom({
  applicantEmail,
  applicantName,
  role,
  applicationId,
  onClose,
}) {
  const roomKey = sanitizeRoomKey(applicationId || applicantEmail || applicantName);
  const roomRef = ref(db, `liveInterviews/${roomKey}`);

  const [session, setSession] = useState({
    status: 'waiting', // 'waiting' | 'live' | 'ended'
    interviewerName: 'Clara Bennett',
    interviewerTitle: 'Senior Recruitment Officer · Elderlycare UK',
    currentQuestion: '',
    questionId: '',
    endedAt: null,
  });
  const [transcript, setTranscript] = useState([]);
  const [answerText, setAnswerText] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const lastSpokenIdRef = useRef('');
  const recognitionRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    set(ref(db, `liveInterviews/${roomKey}/applicantPresence`), {
      name: applicantName || 'Applicant',
      email: applicantEmail || '',
      role: role || 'Care Role',
      applicationId: applicationId || '',
      joinedAt: Date.now(),
      online: true,
    }).catch(() => {});

    return () => {
      update(ref(db, `liveInterviews/${roomKey}/applicantPresence`), {
        online: false,
        leftAt: Date.now(),
      }).catch(() => {});
    };
  }, [roomKey, applicantName, applicantEmail, role, applicationId]);

  useEffect(() => {
    const unsub = onValue(roomRef, (snap) => {
      const val = snap.val();
      if (!val) return;

      const nextSession = {
        status: val.status || 'waiting',
        interviewerName: val.interviewerName || 'Clara Bennett',
        interviewerTitle: val.interviewerTitle || 'Senior Recruitment Officer · Elderlycare UK',
        currentQuestion: val.currentQuestion || '',
        questionId: val.questionId || '',
        endedAt: val.endedAt || null,
      };
      setSession(nextSession);

      if (
        nextSession.status === 'live' &&
        nextSession.currentQuestion &&
        nextSession.questionId &&
        nextSession.questionId !== lastSpokenIdRef.current
      ) {
        lastSpokenIdRef.current = nextSession.questionId;
        speakBritish(
          nextSession.currentQuestion,
          () => setIsSpeaking(true),
          () => setIsSpeaking(false)
        );
      }

      if (nextSession.status === 'ended' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }

      const msgs = val.messages ? Object.entries(val.messages) : [];
      const sorted = msgs
        .map(([id, m]) => ({ id, ...m }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setTranscript(sorted);
    });

    return () => unsub();
  }, [roomKey]);

  useEffect(() => {
    if (session.status !== 'live') return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [session.status]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  const toggleMicSpeechToText = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (micActive) {
      recognitionRef.current?.stop();
      setMicActive(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.lang = 'en-GB';
    rec.interimResults = true;
    rec.continuous = false;
    recognitionRef.current = rec;

    rec.onstart = () => setMicActive(true);
    rec.onresult = (event) => {
      let spoken = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        spoken += event.results[i][0]?.transcript || '';
      }
      if (spoken.trim()) {
        setAnswerText((prev) => (prev ? `${prev.trim()} ${spoken.trim()}` : spoken.trim()));
      }
    };
    rec.onerror = () => setMicActive(false);
    rec.onend = () => setMicActive(false);

    rec.start();
  };

  const handleSendAnswer = async (e) => {
    e.preventDefault();
    const clean = answerText.trim();
    if (!clean || submittingAnswer || session.status === 'ended') return;

    setSubmittingAnswer(true);
    try {
      const msgRef = push(ref(db, `liveInterviews/${roomKey}/messages`));
      await set(msgRef, {
        sender: 'applicant',
        senderName: applicantName || 'Applicant',
        text: clean,
        createdAt: Date.now(),
      });
      setAnswerText('');
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Live Header */}
        <div className="bg-blue-950 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 border-b border-blue-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                session.status === 'live'
                  ? 'bg-red-600 text-white'
                  : session.status === 'ended'
                    ? 'bg-slate-700 text-slate-200'
                    : 'bg-amber-400 text-slate-950'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>
                {session.status === 'live'
                  ? `LIVE · ${mins}:${secs}`
                  : session.status === 'ended'
                    ? 'ENDED'
                    : 'STANDBY'}
              </span>
            </span>
            <span className="font-extrabold text-sm sm:text-base truncate">
              Elderlycare UK Live Interview
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold shrink-0"
          >
            <PhoneOff className="w-4 h-4" />
            <span>Leave</span>
          </button>
        </div>

        {/* Live Interviewer Stage */}
        <div className="p-4 sm:p-6 bg-slate-900 text-white grid sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5 bg-slate-800 rounded-2xl p-4 border border-slate-700 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-blue-900 border border-blue-400/40 flex items-center justify-center shrink-0">
              <UserCheck className="w-7 h-7 text-blue-200" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-base truncate">{session.interviewerName}</p>
              <p className="text-xs text-blue-200 truncate">{session.interviewerTitle}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-950 text-blue-200">
                  UK Voice (en-GB)
                </span>
                {isSpeaking && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                    <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                    <span>Speaking...</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="sm:col-span-7 bg-slate-800/80 rounded-2xl p-4 border border-slate-700 min-h-[104px] flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {session.status === 'ended'
                  ? 'Interview Concluded'
                  : session.currentQuestion
                    ? 'Current Live Question'
                    : 'Waiting for Interviewer'}
              </span>
              {session.currentQuestion && session.status !== 'ended' && (
                <button
                  type="button"
                  onClick={() =>
                    speakBritish(
                      session.currentQuestion,
                      () => setIsSpeaking(true),
                      () => setIsSpeaking(false)
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-200 hover:text-white"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Replay UK Voice</span>
                </button>
              )}
            </div>

            <p className="text-sm sm:text-base font-semibold text-white leading-relaxed">
              {session.status === 'ended'
                ? 'This live interview session has been ended by your Elderlycare UK interviewer. Thank you for your time.'
                : session.currentQuestion ||
                  `Hello ${applicantName || 'Applicant'}, please stay on this screen. Your Elderlycare UK interviewer will begin and ask your questions live.`}
            </p>
          </div>
        </div>

        {/* Live Q&A Feed */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-slate-50">
          {transcript.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">
              Live interview questions and your responses will appear here in real time.
            </p>
          ) : (
            transcript.map((item) => {
              const isInterviewer = item.sender === 'interviewer';
              return (
                <div
                  key={item.id}
                  className={`flex ${isInterviewer ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm ${
                      isInterviewer
                        ? 'bg-blue-950 text-white'
                        : 'bg-white text-slate-900 border border-slate-200'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-bold mb-1 ${
                        isInterviewer ? 'text-blue-200' : 'text-slate-500'
                      }`}
                    >
                      {item.senderName || (isInterviewer ? 'Elderlycare UK Interviewer' : applicantName)}
                    </p>
                    <p className="leading-relaxed whitespace-pre-wrap">{item.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Applicant Real-Time Response Input */}
        {session.status === 'ended' ? (
          <div className="p-4 sm:p-5 bg-emerald-50 border-t border-emerald-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Interview ended by Elderlycare UK.</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-blue-950 text-white text-sm font-bold"
            >
              Back to Portal
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSendAnswer}
            className="p-3.5 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleMicSpeechToText}
              aria-label="Toggle microphone"
              className={`p-3 rounded-xl border transition shrink-0 ${
                micActive
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
              }`}
            >
              {micActive ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Type or speak your live answer..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <button
              type="submit"
              disabled={!answerText.trim() || submittingAnswer}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-bold shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
