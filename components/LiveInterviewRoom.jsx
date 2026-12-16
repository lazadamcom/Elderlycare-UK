'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, onValue, set, update, push } from 'firebase/database';
import { db } from '@/lib/firebase';
import { getRtcConfig } from '@/lib/rtcConfig';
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

function pickBritishFemaleVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const ukVoices = voices.filter((v) => /en[-_]GB/i.test(v.lang));
  const femaleHints =
    /female|woman|libby|sonia|hazel|kate|serena|martha|victoria|fiona|emily|charlotte|chloe/i;
  const maleHints = /\bdaniel\b|\boliver\b|\barthur\b|\bryan\b|\bgeorge\b|\bthomas\b|\bmale\b/i;

  return (
    ukVoices.find((v) => femaleHints.test(v.name)) ||
    ukVoices.find((v) => !maleHints.test(v.name)) ||
    ukVoices[0] ||
    voices.find((v) => /^en[-_]/i.test(v.lang) && femaleHints.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0]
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
    interviewerName: 'Daniel Williams',
    interviewerTitle: 'Elderlycare UK · Recruitment Panel',
    interviewerSpeaking: false,
  });

  const [elapsedSec, setElapsedSec] = useState(0);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [mediaError, setMediaError] = useState('');

  const localVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const captureCanvasRef = useRef(null);
  const streamRef = useRef(null);
  const pcRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const handledOfferSdpRef = useRef('');
  const seenAdminSpokenIdsRef = useRef(new Set());
  const speechQueueRef = useRef([]);
  const speakingOutRef = useRef(false);

  const unlockAudioOutput = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1;
      if (remoteAudioRef.current.srcObject) {
        remoteAudioRef.current.play().catch(() => {});
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // ignore
        }
      }
      if (!speakingOutRef.current && speechQueueRef.current.length > 0) {
        drainSpeechQueue();
      }
    }
  };

  const drainSpeechQueue = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      speakingOutRef.current = false;
      return;
    }
    if (speakingOutRef.current || speechQueueRef.current.length === 0) return;

    const line = speechQueueRef.current.shift();
    if (!line) {
      drainSpeechQueue();
      return;
    }

    speakingOutRef.current = true;
    const utterance = new SpeechSynthesisUtterance(line);
    const ukFemale = pickBritishFemaleVoice();
    if (ukFemale) {
      utterance.voice = ukFemale;
      utterance.lang = ukFemale.lang || 'en-GB';
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.rate = 0.98;
    utterance.pitch = 1.06;

    const done = () => {
      speakingOutRef.current = false;
      drainSpeechQueue();
    };

    utterance.onend = done;
    utterance.onerror = done;

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      done();
    }
  };

  const enqueueAdminSpeech = (text) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    speechQueueRef.current.push(clean);
    drainSpeechQueue();
  };

  const cleanupPeer = () => {
    pendingCandidatesRef.current = [];
    handledOfferSdpRef.current = '';
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
  };

  const ensurePeerConnection = async (mediaStream) => {
    if (pcRef.current) return pcRef.current;

    const rtcConfig = await getRtcConfig();
    const pc = new RTCPeerConnection(rtcConfig);
    pcRef.current = pc;

    const activeStream = mediaStream || streamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach((track) => {
        pc.addTrack(track, activeStream);
      });
    }

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams || [];
      if (remoteAudioRef.current && remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.muted = false;
        remoteAudioRef.current.volume = 1;
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        push(
          ref(db, `liveInterviews/${roomKey}/webrtc/applicantCandidates`),
          event.candidate.toJSON()
        ).catch(() => {});
      }
    };

    return pc;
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
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setMediaError('Microphone/camera is not supported on this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        stream.getAudioTracks().forEach((t) => {
          t.enabled = micOn;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = camOn;
        });

        streamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        if (pcRef.current) {
          stream.getTracks().forEach((track) => {
            pcRef.current.addTrack(track, stream);
          });
        }
      } catch {
        if (active) {
          setMediaError('Please allow microphone and camera access so the interviewer can hear you.');
          setCamOn(false);
          setMicOn(false);
        }
      }
    }

    startMedia();

    return () => {
      active = false;
      cleanupPeer();
      speechQueueRef.current = [];
      speakingOutRef.current = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const offerRef = ref(db, `liveInterviews/${roomKey}/webrtc/adminOffer`);
    const unsubOffer = onValue(offerRef, async (snap) => {
      const offer = snap.val();
      if (!offer?.sdp || offer.sdp === handledOfferSdpRef.current) return;
      handledOfferSdpRef.current = offer.sdp;

      try {
        const pc = await ensurePeerConnection(streamRef.current);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));

        for (const cand of pendingCandidatesRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingCandidatesRef.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        await set(ref(db, `liveInterviews/${roomKey}/webrtc/applicantAnswer`), {
          type: answer.type,
          sdp: answer.sdp,
          updatedAt: Date.now(),
        });
      } catch {
        // ignore negotiation errors until next offer
      }
    });

    const adminCandRef = ref(db, `liveInterviews/${roomKey}/webrtc/adminCandidates`);
    const seenCandKeys = new Set();
    const unsubCands = onValue(adminCandRef, async (snap) => {
      const val = snap.val() || {};
      const seenInSnapshot = new Set();
      for (const [key, cand] of Object.entries(val)) {
        if (!cand) continue;
        if (seenCandKeys.has(key)) continue;
        seenInSnapshot.add(key);
        if (pcRef.current?.remoteDescription) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        } else {
          pendingCandidatesRef.current.push(cand);
        }
      }
      seenInSnapshot.forEach((k) => seenCandKeys.add(k));
    });

    return () => {
      unsubOffer();
      unsubCands();
    };
  }, [roomKey]);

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
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.55);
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
    update(ref(db, `liveInterviews/${roomKey}/applicantCall`), {
      speaking: Boolean(micOn && session.status !== 'ended'),
      updatedAt: Date.now(),
    }).catch(() => {});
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

      setSession({
        status: val.status || 'waiting',
        interviewerName: val.interviewerName || 'Daniel Williams',
        interviewerTitle: val.interviewerTitle || 'Elderlycare UK · Recruitment Panel',
        interviewerSpeaking: Boolean(val.interviewerSpeaking),
      });

      if (
        val.status === 'live' &&
        val.spokenPrompt &&
        val.spokenId &&
        String(val.spokenId).startsWith('adm_') &&
        !seenAdminSpokenIdsRef.current.has(val.spokenId)
      ) {
        seenAdminSpokenIdsRef.current.add(val.spokenId);
        enqueueAdminSpeech(val.spokenPrompt);
      }

      if (val.status === 'ended') {
        cleanupPeer();
        speechQueueRef.current = [];
        speakingOutRef.current = false;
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

  return (
    <div
      onClick={unlockAudioOutput}
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline muted={false} className="hidden" />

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
          <div className="w-full max-w-5xl flex flex-col md:flex-row items-center justify-center gap-5">
            <div className="w-full md:w-80 lg:w-96 aspect-video md:aspect-[4/3] rounded-3xl bg-slate-900/90 border border-blue-400/25 shadow-2xl flex flex-col items-center justify-center p-5 text-center shrink-0">
              <div
                className={`w-20 h-20 rounded-full bg-blue-900 border-4 flex items-center justify-center transition ${
                  session.interviewerSpeaking ? 'border-emerald-400 scale-105' : 'border-blue-400/40'
                }`}
              >
                <UserCheck className="w-10 h-10 text-blue-100" />
              </div>

              <div className="mt-3 space-y-1">
                <p className="text-lg sm:text-xl font-extrabold">{session.interviewerName}</p>
                <p className="text-xs text-blue-200">{session.interviewerTitle}</p>
              </div>

              {session.interviewerSpeaking && (
                <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                  <Volume2 className="w-4 h-4 animate-pulse" />
                  <span>Interviewer Speaking</span>
                </div>
              )}
            </div>

            <div className="w-full max-w-sm sm:max-w-md md:flex-1 aspect-video max-h-[68vh] rounded-3xl bg-slate-800 border-2 border-white/30 overflow-hidden shadow-2xl relative flex items-center justify-center">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${camOn ? 'block' : 'hidden'}`}
              />
              {!camOn && (
                <div className="text-center px-3">
                  <VideoOff className="w-8 h-8 text-slate-400 mx-auto mb-1.5" />
                  <span className="text-xs font-bold text-slate-300">Camera Off</span>
                </div>
              )}
              <span className="absolute bottom-2 left-2.5 px-2.5 py-1 rounded-lg bg-black/70 text-xs font-bold">
                You · {micOn ? 'Mic On' : 'Muted'}
              </span>
            </div>
          </div>
        )}

        {mediaError && (
          <p className="mt-3 text-xs font-semibold text-amber-300">{mediaError}</p>
        )}
      </div>

      {session.status !== 'ended' && (
        <div className="px-4 py-4 bg-slate-900 border-t border-slate-800 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => {
              unlockAudioOutput();
              setMicOn((prev) => !prev);
            }}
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
            onClick={() => {
              unlockAudioOutput();
              setCamOn((prev) => !prev);
            }}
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
