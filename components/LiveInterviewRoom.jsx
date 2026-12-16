'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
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
  const renegotiatingRef = useRef(false);

  const unlockAudioOutput = useCallback(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1;
      if (remoteAudioRef.current.srcObject) {
        remoteAudioRef.current.play().catch(() => {});
      }
    }
  }, []);

  const cleanupPeer = useCallback(() => {
    pendingCandidatesRef.current = [];
    handledOfferSdpRef.current = '';
    renegotiatingRef.current = false;
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
  }, []);

  const createAndSendAnswer = useCallback(
    async (pc, offer) => {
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
    },
    [roomKey]
  );

  const ensurePeerConnection = useCallback(
    async (mediaStream) => {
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

      pc.oniceconnectionstatechange = async () => {
        const state = pc.iceConnectionState;
        if ((state === 'failed' || state === 'disconnected') && !renegotiatingRef.current) {
          renegotiatingRef.current = true;
          try {
            const offer = await pc.createOffer({ iceRestart: true });
            await pc.setLocalDescription(offer);
            await set(ref(db, `liveInterviews/${roomKey}/webrtc/applicantRestartOffer`), {
              type: offer.type,
              sdp: offer.sdp,
              createdAt: Date.now(),
            });
          } catch {
            // ignore transient restart errors
          } finally {
            setTimeout(() => {
              renegotiatingRef.current = false;
            }, 1500);
          }
        }
      };

      return pc;
    },
    [roomKey]
  );

  useEffect(() => {
    let active = true;

    async function startMedia() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setMediaError('Microphone/camera is not supported on this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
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
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [cleanupPeer]);

  useEffect(() => {
    const offerRef = ref(db, `liveInterviews/${roomKey}/webrtc/adminOffer`);
    const unsubOffer = onValue(offerRef, async (snap) => {
      const offer = snap.val();
      if (!offer?.sdp || offer.sdp === handledOfferSdpRef.current) return;
      handledOfferSdpRef.current = offer.sdp;

      try {
        const pc = await ensurePeerConnection(streamRef.current);
        await createAndSendAnswer(pc, offer);
      } catch {
        // ignore negotiation errors until next offer
      }
    });

    const restartAnsRef = ref(db, `liveInterviews/${roomKey}/webrtc/adminRestartAnswer`);
    let lastRestartAnsSdp = '';
    const unsubRestartAns = onValue(restartAnsRef, async (snap) => {
      const ans = snap.val();
      const pc = pcRef.current;
      if (!ans?.sdp || !pc || ans.sdp === lastRestartAnsSdp) return;
      if (pc.signalingState !== 'have-local-offer') return;
      lastRestartAnsSdp = ans.sdp;
      await pc.setRemoteDescription(new RTCSessionDescription(ans)).catch(() => {});
    });

    const adminCandRef = ref(db, `liveInterviews/${roomKey}/webrtc/adminCandidates`);
    const seenCandKeys = new Set();
    const unsubCands = onValue(adminCandRef, async (snap) => {
      const val = snap.val() || {};
      const seenInSnapshot = new Set();
      for (const [key, cand] of Object.entries(val)) {
        if (!cand || seenCandKeys.has(key)) continue;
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
      unsubRestartAns();
      unsubCands();
    };
  }, [roomKey, ensurePeerConnection, createAndSendAnswer]);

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
      canvas.height = 540;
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

      if (val.status === 'ended') {
        cleanupPeer();
      }
    });

    return () => unsub();
  }, [roomKey, cleanupPeer]);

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

      <div className="flex-1 relative bg-gradient-to-b from-slate-900 via-blue-950 to-slate-950 flex flex-col items-center justify-center p-4 overflow-y-auto">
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
          <div className="w-full max-w-6xl flex flex-col md:flex-row items-stretch justify-center gap-5">
            <div className="w-full md:w-80 lg:w-96 min-h-[220px] md:h-[72vh] md:max-h-[82vh] rounded-3xl bg-slate-900/90 border border-blue-400/25 shadow-2xl flex flex-col items-center justify-center p-5 text-center shrink-0">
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

            <div className="w-full md:flex-1 min-h-[340px] sm:min-h-[420px] md:h-[72vh] md:max-h-[82vh] rounded-3xl bg-slate-800 border-2 border-white/30 overflow-hidden shadow-2xl relative flex items-center justify-center">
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
