'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, onValue, set, update } from 'firebase/database';
import { db } from '@/lib/firebase';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  UserCheck,
  Radio,
  CheckCircle2,
} from 'lucide-react';

function getRoomKey({ applicantEmail, applicationId, applicantName }) {
  const raw = String(applicantEmail || applicationId || applicantName || 'applicant')
    .trim()
    .toLowerCase();
  return raw.replace(/[^a-z0-9]/g, '_');
}

function normalizePhrase(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickBritishFemaleVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const ukVoices = voices.filter((v) => /en-GB|en_GB/i.test(v.lang));
  const femaleHints =
    /female|woman|libby|sonia|hazel|kate|serena|martha|victoria|fiona|emily|charlotte|chloe/i;
  const maleHints = /\bdaniel\b|\boliver\b|\barthur\b|\bryan\b|\bgeorge\b|\bthomas\b|\bmale\b/i;

  return (
    ukVoices.find((v) => femaleHints.test(v.name)) ||
    ukVoices.find((v) => !maleHints.test(v.name)) ||
    ukVoices[0] ||
    voices.find((v) => femaleHints.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

export default function LiveInterviewRoom({
  applicantEmail,
  applicantName,
  role,
  applicationId,
  onClose,
}) {
  const roomKey = getRoomKey({ applicantEmail, applicationId, applicantName });
  const roomRef = ref(db, `liveInterviews/${roomKey}`);

  const [session, setSession] = useState({
    status: 'waiting',
    interviewerName: 'Clara Bennett',
    interviewerTitle: 'Elderlycare UK · Recruitment Panel',
    spokenPrompt: '',
    spokenId: '',
    interviewerSpeaking: false,
  });

  const [elapsedSec, setElapsedSec] = useState(0);
  const [isInterviewerSpeaking, setIsInterviewerSpeaking] = useState(false);

  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [mediaError, setMediaError] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');

  const localVideoRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);
  const micActiveRef = useRef(false);
  const isSpeakingOutRef = useRef(false);
  const ttsQueueRef = useRef([]);
  const lastSentNormRef = useRef('');
  const lastSentAtRef = useRef(0);
  const lastHeardNormRef = useRef('');
  const lastHeardAtRef = useRef(0);
  const seenSpokenIdsRef = useRef(new Set());

  const stopRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const startRecognitionNow = () => {
    if (typeof window === 'undefined') return;
    if (!micActiveRef.current || isSpeakingOutRef.current) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    stopRecognition();

    try {
      const rec = new SpeechRecognition();
      rec.lang = 'en-GB';
      rec.interimResults = false;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onresult = (event) => {
        if (!micActiveRef.current || isSpeakingOutRef.current) return;
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i]?.isFinal) {
            finalChunk += `${event.results[i][0]?.transcript || ''} `;
          }
        }
        const clean = finalChunk.replace(/\s+/g, ' ').trim();
        const norm = normalizePhrase(clean);
        if (!clean || !norm) return;

        const now = Date.now();
        if (norm === lastSentNormRef.current && now - lastSentAtRef.current < 3000) {
          return;
        }
        lastSentNormRef.current = norm;
        lastSentAtRef.current = now;

        setLiveTranscript(clean);
        update(ref(db, `liveInterviews/${roomKey}/applicantCall`), {
          speaking: true,
          transcript: clean,
          spokenPrompt: clean,
          spokenId: `app_${now}_${Math.random().toString(36).slice(2, 6)}`,
          updatedAt: now,
        }).catch(() => {});
      };

      rec.onerror = () => {
        // Retry on transient speech errors while active
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (micActiveRef.current && !isSpeakingOutRef.current) {
          setTimeout(() => {
            if (micActiveRef.current && !isSpeakingOutRef.current) {
              startRecognitionNow();
            }
          }, 180);
        }
      };

      rec.start();
    } catch {
      // ignore if browser blocks until gesture
    }
  };

  const drainTtsQueue = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      isSpeakingOutRef.current = false;
      setIsInterviewerSpeaking(false);
      return;
    }
    if (isSpeakingOutRef.current || ttsQueueRef.current.length === 0) return;

    const text = ttsQueueRef.current.shift();
    if (!text) {
      drainTtsQueue();
      return;
    }

    isSpeakingOutRef.current = true;
    setIsInterviewerSpeaking(true);
    stopRecognition();

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickBritishFemaleVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'en-GB';
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.rate = 0.98;
    utterance.pitch = 1.06;

    const finishUtterance = () => {
      if (ttsQueueRef.current.length > 0) {
        isSpeakingOutRef.current = false;
        drainTtsQueue();
        return;
      }
      isSpeakingOutRef.current = false;
      setIsInterviewerSpeaking(false);
      if (micActiveRef.current) {
        setTimeout(() => startRecognitionNow(), 250);
      }
    };

    utterance.onend = finishUtterance;
    utterance.onerror = finishUtterance;

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      finishUtterance();
    }
  };

  const enqueueInterviewerSpeech = (text) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const norm = normalizePhrase(clean);
    if (!clean || !norm) return;
    const now = Date.now();
    if (norm === lastHeardNormRef.current && now - lastHeardAtRef.current < 3000) {
      return;
    }
    lastHeardNormRef.current = norm;
    lastHeardAtRef.current = now;
    ttsQueueRef.current.push(clean);
    drainTtsQueue();
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }

    let active = true;
    async function startMedia() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: true,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        if (active) {
          setMediaError('Camera/microphone access is off or unavailable.');
          setCamOn(false);
          setMicOn(false);
        }
      }
    }

    startMedia();

    // Unlock speech/recognition on first tap anywhere inside the room
    const unlockOnInteraction = () => {
      if (micActiveRef.current && !recognitionRef.current && !isSpeakingOutRef.current) {
        startRecognitionNow();
      }
    };
    window.addEventListener('pointerdown', unlockOnInteraction, { passive: true });

    return () => {
      active = false;
      micActiveRef.current = false;
      ttsQueueRef.current = [];
      stopRecognition();
      window.removeEventListener('pointerdown', unlockOnInteraction);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!camOn || session.status === 'ended') {
      update(ref(db, `liveInterviews/${roomKey}/applicantCall`), {
        videoFrame: '',
        cameraActive: false,
      }).catch(() => {});
      return;
    }

    const interval = setInterval(() => {
      const vid = localVideoRef.current;
      if (!vid || vid.readyState < 2) return;
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const canvas = captureCanvasRef.current;
      canvas.width = 240;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.45);
      update(ref(db, `liveInterviews/${roomKey}/applicantCall`), {
        videoFrame: dataUrl,
        cameraActive: true,
        frameUpdatedAt: Date.now(),
      }).catch(() => {});
    }, 350);

    return () => clearInterval(interval);
  }, [camOn, session.status, roomKey]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = camOn;
      });
    }
  }, [camOn]);

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = micOn;
      });
    }

    const shouldListen = micOn && session.status !== 'ended';
    micActiveRef.current = shouldListen;

    if (shouldListen) {
      startRecognitionNow();
    } else {
      stopRecognition();
      update(ref(db, `liveInterviews/${roomKey}/applicantCall`), {
        speaking: false,
        updatedAt: Date.now(),
      }).catch(() => {});
    }
  }, [micOn, session.status, roomKey]);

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
        interviewerTitle: val.interviewerTitle || 'Elderlycare UK · Recruitment Panel',
        spokenPrompt: val.spokenPrompt || '',
        spokenId: val.spokenId || '',
        interviewerSpeaking: Boolean(val.interviewerSpeaking),
      };
      setSession(nextSession);

      if (
        nextSession.status === 'live' &&
        nextSession.spokenPrompt &&
        nextSession.spokenId &&
        String(nextSession.spokenId).startsWith('adm_') &&
        !seenSpokenIdsRef.current.has(nextSession.spokenId)
      ) {
        seenSpokenIdsRef.current.add(nextSession.spokenId);
        enqueueInterviewerSpeech(nextSession.spokenPrompt);
      }

      if (nextSession.status === 'ended') {
        micActiveRef.current = false;
        ttsQueueRef.current = [];
        stopRecognition();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
        }
      }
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

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const speakingNow = isInterviewerSpeaking || session.interviewerSpeaking;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      <div className="px-4 sm:px-6 py-3.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-3">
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
                  : 'CONNECTING'}
            </span>
          </span>
          <span className="font-extrabold text-sm sm:text-base truncate">
            Elderlycare UK Video Interview
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs sm:text-sm font-bold shrink-0"
        >
          Exit Call
        </button>
      </div>

      <div className="flex-1 relative bg-gradient-to-b from-slate-900 via-blue-950 to-slate-950 flex flex-col items-center justify-center p-4 overflow-hidden">
        {session.status === 'ended' ? (
          <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-3xl p-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <h2 className="text-xl sm:text-2xl font-extrabold">Interview Completed</h2>
            <p className="text-sm text-slate-300">
              Your live video interview with Elderlycare UK has concluded.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold"
            >
              Return to Portal
            </button>
          </div>
        ) : (
          <div className="w-full max-w-4xl flex flex-col md:flex-row items-center justify-center gap-4">
            <div className="w-full md:flex-1 aspect-video max-h-[62vh] rounded-3xl bg-slate-900/90 border border-blue-400/25 shadow-2xl flex flex-col items-center justify-center p-6 text-center">
              <div
                className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-blue-900 border-4 flex items-center justify-center transition ${
                  speakingNow ? 'border-emerald-400 scale-105' : 'border-blue-400/40'
                }`}
              >
                <UserCheck className="w-12 h-12 text-blue-100" />
              </div>

              <div className="mt-4 space-y-1">
                <p className="text-lg sm:text-2xl font-extrabold">{session.interviewerName}</p>
                <p className="text-xs sm:text-sm text-blue-200">{session.interviewerTitle}</p>
              </div>

              {speakingNow && (
                <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                  <Volume2 className="w-4 h-4 animate-pulse" />
                  <span>Speaking (British English)</span>
                </div>
              )}
            </div>

            <div className="w-44 h-36 sm:w-52 sm:h-40 md:w-56 md:h-44 rounded-2xl bg-slate-800 border-2 border-white/25 overflow-hidden shadow-xl relative flex items-center justify-center shrink-0">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${camOn ? 'block' : 'hidden'}`}
              />
              {!camOn && (
                <div className="text-center px-2">
                  <VideoOff className="w-6 h-6 text-slate-400 mx-auto mb-1" />
                  <span className="text-[11px] font-bold text-slate-300">Camera Off</span>
                </div>
              )}
              <span className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded bg-black/65 text-[10px] font-bold">
                You
              </span>
            </div>
          </div>
        )}

        {mediaError && (
          <p className="mt-3 text-xs font-semibold text-amber-300">{mediaError}</p>
        )}

        {micOn && liveTranscript && session.status !== 'ended' && (
          <p className="mt-3 max-w-2xl text-center text-xs sm:text-sm text-blue-100 bg-slate-900/80 border border-slate-700 px-4 py-2 rounded-xl">
            {liveTranscript}
          </p>
        )}
      </div>

      {session.status !== 'ended' && (
        <div className="px-4 py-4 bg-slate-900 border-t border-slate-800 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setMicOn((prev) => !prev)}
            aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
            className={`w-13 h-13 p-3.5 rounded-full border transition flex items-center justify-center ${
              micOn
                ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-600'
                : 'bg-amber-500 text-slate-950 border-amber-400'
            }`}
          >
            {micOn ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
          </button>

          <button
            type="button"
            onClick={() => setCamOn((prev) => !prev)}
            aria-label={camOn ? 'Turn camera off' : 'Turn camera on'}
            className={`w-13 h-13 p-3.5 rounded-full border transition flex items-center justify-center ${
              camOn
                ? 'bg-slate-800 hover:bg-slate-700 text-white border-slate-600'
                : 'bg-amber-500 text-slate-950 border-amber-400'
            }`}
          >
            {camOn ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="End call"
            className="w-13 h-13 p-3.5 rounded-full bg-red-600 hover:bg-red-700 text-white transition flex items-center justify-center"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
}
