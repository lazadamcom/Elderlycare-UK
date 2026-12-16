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
  Paperclip,
  FileText,
  Loader2,
  RotateCcw,
  Video,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
} from 'lucide-react';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'crypto', label: 'Crypto', icon: Wallet },
  { id: 'applicants', label: 'Applicants', icon: Users },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function sanitizeInterviewRoomKey(app) {
  const raw = String(app?.email || app?.applicationId || app?.id || app?.fullName || 'applicant')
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
  if (!voices.length) return null;

  const ukVoices = voices.filter((v) => /en[-_]GB/i.test(v.lang));
  const femaleHints =
    /female|woman|libby|sonia|hazel|kate|serena|martha|victoria|fiona|emily|charlotte|chloe/i;

  return (
    ukVoices.find((v) => femaleHints.test(v.name)) ||
    ukVoices[0] ||
    voices.find((v) => /^en[-_]/i.test(v.lang) && femaleHints.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0]
  );
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('card');
  const [cardPayments, setCardPayments] = useState([]);
  const [cryptoPayments, setCryptoPayments] = useState([]);
  const [applications, setApplications] = useState([]);
  const [chatThreads, setChatThreads] = useState([]);
  const [selectedThread, setSelectedThread] = useState(null); // { basePath, threadKey }
  const [threadMessages, setThreadMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [busyActionId, setBusyActionId] = useState('');
  const [reopenedAppId, setReopenedAppId] = useState('');

  const [activeInterviewApp, setActiveInterviewApp] = useState(null);
  const [interviewRoomState, setInterviewRoomState] = useState({
    status: 'waiting',
    applicantCall: {},
  });
  const [adminMicOn, setAdminMicOn] = useState(false);
  const [spokenText, setSpokenText] = useState('');

  const activeRoomKeyRef = useRef('');
  const recognitionRef = useRef(null);
  const adminMicKeepAliveRef = useRef(false);
  const isSpeakingOutRef = useRef(false);
  const ttsQueueRef = useRef([]);
  const lastAdminNormRef = useRef('');
  const lastAdminAtRef = useRef(0);
  const lastHeardNormRef = useRef('');
  const lastHeardAtRef = useRef(0);
  const seenApplicantSpokenIdsRef = useRef(new Set());

  const remoteApplicantAudioRef = useRef(null);
  const adminStreamRef = useRef(null);
  const adminPcRef = useRef(null);
  const handledAnswerSdpRef = useRef('');

  const chatBoxRef = useRef(null);
  const chatFileInputRef = useRef(null);

  const cleanupAdminRtc = () => {
    handledAnswerSdpRef.current = '';
    if (adminPcRef.current) {
      try {
        adminPcRef.current.ontrack = null;
        adminPcRef.current.onicecandidate = null;
        adminPcRef.current.close();
      } catch {
        // ignore
      }
      adminPcRef.current = null;
    }
    if (adminStreamRef.current) {
      adminStreamRef.current.getTracks().forEach((t) => t.stop());
      adminStreamRef.current = null;
    }
    if (remoteApplicantAudioRef.current) {
      remoteApplicantAudioRef.current.srcObject = null;
    }
  };

  const renegotiateAdminOffer = async (roomKey) => {
    const targetKey = roomKey || activeRoomKeyRef.current;
    const pc = adminPcRef.current;
    if (!targetKey || !pc) return;

    handledAnswerSdpRef.current = '';
    await update(ref(db, `liveInterviews/${targetKey}/webrtc`), {
      applicantAnswer: null,
    }).catch(() => {});

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await set(ref(db, `liveInterviews/${targetKey}/webrtc/adminOffer`), {
      type: offer.type,
      sdp: offer.sdp,
      createdAt: Date.now(),
    });
  };

  const startAdminWebRtcForRoom = async (roomKey) => {
    cleanupAdminRtc();
    if (typeof window === 'undefined' || !window.RTCPeerConnection) return;

    await set(ref(db, `liveInterviews/${roomKey}/webrtc`), {
      adminOffer: null,
      applicantAnswer: null,
      adminCandidates: null,
      applicantCandidates: null,
    }).catch(() => {});

    const pc = new RTCPeerConnection(RTC_CONFIG);
    adminPcRef.current = pc;

    pc.addTransceiver('audio', { direction: 'sendrecv' });
    pc.addTransceiver('video', { direction: 'recvonly' });

    pc.ontrack = (event) => {
      const [incomingStream] = event.streams || [];
      if (remoteApplicantAudioRef.current && incomingStream) {
        remoteApplicantAudioRef.current.srcObject = incomingStream;
        remoteApplicantAudioRef.current.muted = false;
        remoteApplicantAudioRef.current.volume = 1;
        remoteApplicantAudioRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        push(
          ref(db, `liveInterviews/${roomKey}/webrtc/adminCandidates`),
          event.candidate.toJSON()
        ).catch(() => {});
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await set(ref(db, `liveInterviews/${roomKey}/webrtc/adminOffer`), {
      type: offer.type,
      sdp: offer.sdp,
      createdAt: Date.now(),
    });
  };

  const stopAdminRecognition = () => {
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

  const sendAdminChunk = (roomKey, phrase) => {
    const targetKey = roomKey || activeRoomKeyRef.current;
    if (!targetKey) return;
    const clean = String(phrase || '').replace(/\s+/g, ' ').trim();
    const norm = normalizePhrase(clean);
    if (!clean || !norm) return;

    const now = Date.now();
    if (norm === lastAdminNormRef.current && now - lastAdminAtRef.current < 3000) {
      return;
    }
    lastAdminNormRef.current = norm;
    lastAdminAtRef.current = now;
    setSpokenText(clean);

    const spokenId = `adm_${now}_${Math.random().toString(36).slice(2, 6)}`;
    update(ref(db, `liveInterviews/${targetKey}`), {
      status: 'live',
      spokenPrompt: clean,
      spokenId,
      interviewerSpeaking: true,
      updatedAt: now,
    }).catch(() => {});
  };

  const startAdminRecognitionNow = (roomKey) => {
    if (typeof window === 'undefined') return;
    const targetKey = roomKey || activeRoomKeyRef.current;
    if (!targetKey || !adminMicKeepAliveRef.current) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    stopAdminRecognition();

    try {
      const rec = new SpeechRecognition();
      rec.lang = 'en-GB';
      rec.interimResults = false;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onresult = (event) => {
        if (!adminMicKeepAliveRef.current) return;
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i]?.isFinal) {
            finalChunk += `${event.results[i][0]?.transcript || ''} `;
          }
        }
        if (finalChunk.trim()) {
          sendAdminChunk(targetKey, finalChunk);
        }
      };

      rec.onerror = () => {
        // Handled on end
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (adminMicKeepAliveRef.current) {
          setTimeout(() => {
            if (adminMicKeepAliveRef.current) {
              startAdminRecognitionNow(targetKey);
            }
          }, 180);
        }
      };

      rec.start();
    } catch {
      // ignore
    }
  };

  const drainApplicantSpeechQueue = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      isSpeakingOutRef.current = false;
      return;
    }
    if (isSpeakingOutRef.current || ttsQueueRef.current.length === 0) return;

    const line = ttsQueueRef.current.shift();
    if (!line) {
      drainApplicantSpeechQueue();
      return;
    }

    isSpeakingOutRef.current = true;

    const utterance = new SpeechSynthesisUtterance(line);
    const ukFemale = pickBritishFemaleVoice();
    if (ukFemale) {
      utterance.voice = ukFemale;
      utterance.lang = ukFemale.lang || 'en-GB';
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.rate = 0.98;
    utterance.pitch = 1.08;

    const finishLine = () => {
      if (ttsQueueRef.current.length > 0) {
        isSpeakingOutRef.current = false;
        drainApplicantSpeechQueue();
        return;
      }
      isSpeakingOutRef.current = false;
    };

    utterance.onend = finishLine;
    utterance.onerror = finishLine;

    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      finishLine();
    }
  };

  const enqueueApplicantSpeech = (text) => {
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
    drainApplicantSpeechQueue();
  };

  const clearSpeechPlayback = () => {
    ttsQueueRef.current = [];
    isSpeakingOutRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }
    return () => {
      adminMicKeepAliveRef.current = false;
      stopAdminRecognition();
      clearSpeechPlayback();
      cleanupAdminRtc();
    };
  }, []);

  useEffect(() => {
    if (!activeInterviewApp) return;
    const roomKey = sanitizeInterviewRoomKey(activeInterviewApp);

    const ansRef = ref(db, `liveInterviews/${roomKey}/webrtc/applicantAnswer`);
    const unsubAns = onValue(ansRef, async (snap) => {
      const ans = snap.val();
      const pc = adminPcRef.current;
      if (!ans?.sdp || !pc || ans.sdp === handledAnswerSdpRef.current) return;
      if (pc.signalingState !== 'have-local-offer') return;
      handledAnswerSdpRef.current = ans.sdp;
      await pc.setRemoteDescription(new RTCSessionDescription(ans)).catch(() => {});
    });

    const appCandRef = ref(db, `liveInterviews/${roomKey}/webrtc/applicantCandidates`);
    const seenKeys = new Set();
    const unsubCands = onValue(appCandRef, async (snap) => {
      const val = snap.val() || {};
      const pc = adminPcRef.current;
      if (!pc) return;
      for (const [key, cand] of Object.entries(val)) {
        if (seenKeys.has(key) || !cand) continue;
        seenKeys.add(key);
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      }
    });

    return () => {
      unsubAns();
      unsubCands();
    };
  }, [activeInterviewApp]);

  useEffect(() => {
    if (!activeInterviewApp) {
      activeRoomKeyRef.current = '';
      setInterviewRoomState({ status: 'waiting', applicantCall: {} });
      return;
    }
    const roomKey = sanitizeInterviewRoomKey(activeInterviewApp);
    activeRoomKeyRef.current = roomKey;

    const unsub = onValue(ref(db, `liveInterviews/${roomKey}`), (snap) => {
      const val = snap.val() || { status: 'waiting', applicantCall: {} };
      setInterviewRoomState(val);

      const appCall = val?.applicantCall || {};
      if (
        val?.status === 'live' &&
        appCall.spokenPrompt &&
        appCall.spokenId &&
        String(appCall.spokenId).startsWith('app_') &&
        !seenApplicantSpokenIdsRef.current.has(appCall.spokenId)
      ) {
        seenApplicantSpokenIdsRef.current.add(appCall.spokenId);
        enqueueApplicantSpeech(appCall.spokenPrompt);
      }

      if (val?.status === 'ended') {
        clearSpeechPlayback();
        cleanupAdminRtc();
      }
    });
    return () => unsub();
  }, [activeInterviewApp]);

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

  useEffect(() => {
    const cryptoRef = ref(db, 'cryptoPayments');
    const unsub = onValue(cryptoRef, (snap) => {
      const val = snap.val() || {};
      const rows = Object.entries(val)
        .map(([id, item]) => ({ id, ...item }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setCryptoPayments(rows);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const appsRef = ref(db, 'applications');
    const unsub = onValue(appsRef, (snap) => {
      const val = snap.val() || {};
      const rows = Object.entries(val).map(([id, item]) => ({ id, ...item }));
      setApplications(rows);
    });
    return () => unsub();
  }, []);

  // Merge both supportChats and chats so visitor and applicant live chats both appear
  useEffect(() => {
    let supportData = {};
    let legacyData = {};

    const syncThreads = () => {
      const merged = [];

      Object.entries(supportData).forEach(([key, thread]) => {
        const meta = thread?.meta || {};
        const msgs = Object.values(thread?.messages || {});
        const latestMsg = msgs[msgs.length - 1] || {};
        merged.push({
          uid: `supportChats/${key}`,
          basePath: 'supportChats',
          threadKey: key,
          label: meta.applicantName || meta.applicantEmail || latestMsg.senderName || key,
          lastMessage: meta.lastMessage || latestMsg.text || latestMsg.fileName || '',
          updatedAt: meta.updatedAt || latestMsg.createdAt || 0,
        });
      });

      Object.entries(legacyData).forEach(([key, thread]) => {
        const meta = thread?.meta || {};
        const msgs = Object.values(thread?.messages || {});
        const latestMsg = msgs[msgs.length - 1] || {};
        merged.push({
          uid: `chats/${key}`,
          basePath: 'chats',
          threadKey: key,
          label: meta.applicantName || meta.applicantEmail || latestMsg.senderName || key,
          lastMessage: meta.lastMessage || latestMsg.text || latestMsg.fileName || '',
          updatedAt: meta.updatedAt || latestMsg.createdAt || 0,
        });
      });

      merged.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setChatThreads(merged);
      setSelectedThread((prev) => prev || (merged.length > 0 ? merged[0] : null));
    };

    const unsubSupport = onValue(ref(db, 'supportChats'), (snap) => {
      supportData = snap.val() || {};
      syncThreads();
    });

    const unsubLegacy = onValue(ref(db, 'chats'), (snap) => {
      legacyData = snap.val() || {};
      syncThreads();
    });

    return () => {
      unsubSupport();
      unsubLegacy();
    };
  }, []);

  useEffect(() => {
    if (!selectedThread?.threadKey) {
      setThreadMessages([]);
      return;
    }
    const basePath = selectedThread.basePath || 'supportChats';
    const msgsRef = ref(db, `${basePath}/${selectedThread.threadKey}/messages`);
    const unsub = onValue(msgsRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .map(([id, item]) => ({ id, ...item }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setThreadMessages(list);
    });
    return () => unsub();
  }, [selectedThread]);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [threadMessages, activeTab]);

  const handleOpenApplicantInterview = async (app) => {
    const roomKey = sanitizeInterviewRoomKey(app);
    activeRoomKeyRef.current = roomKey;
    setActiveInterviewApp(app);
    setSpokenText('');
    lastAdminNormRef.current = '';
    lastAdminAtRef.current = 0;
    lastHeardNormRef.current = '';
    lastHeardAtRef.current = 0;
    seenApplicantSpokenIdsRef.current.clear();

    await update(ref(db, `liveInterviews/${roomKey}`), {
      status: 'live',
      interviewerName: 'Clara Bennett',
      interviewerTitle: 'Elderlycare UK · Recruitment Panel',
      applicantName: app.fullName || '',
      applicantEmail: app.email || '',
      startedAt: Date.now(),
      endedAt: null,
    });

    await startAdminWebRtcForRoom(roomKey);
  };

  const handleToggleAdminMic = async () => {
    if (!activeInterviewApp) return;
    const roomKey = sanitizeInterviewRoomKey(activeInterviewApp);
    activeRoomKeyRef.current = roomKey;

    if (adminMicOn) {
      adminMicKeepAliveRef.current = false;
      stopAdminRecognition();
      if (adminStreamRef.current) {
        adminStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      setAdminMicOn(false);
      await update(ref(db, `liveInterviews/${roomKey}`), {
        interviewerSpeaking: false,
      });
      return;
    }

    adminMicKeepAliveRef.current = true;
    lastAdminNormRef.current = '';
    lastAdminAtRef.current = 0;
    setSpokenText('');
    setAdminMicOn(true);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) {
        try {
          window.speechSynthesis.resume();
        } catch {
          // ignore
        }
      }
    }
    await update(ref(db, `liveInterviews/${roomKey}`), {
      status: 'live',
      interviewerSpeaking: true,
      updatedAt: Date.now(),
    });

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      adminPcRef.current
    ) {
      try {
        if (!adminStreamRef.current) {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          adminStreamRef.current = micStream;
          const audioTransceiver = adminPcRef.current
            .getTransceivers()
            .find((t) => t.receiver?.track?.kind === 'audio');
          const audioTrack = micStream.getAudioTracks()[0];
          if (audioTransceiver && audioTrack) {
            await audioTransceiver.sender.replaceTrack(audioTrack);
            audioTransceiver.direction = 'sendrecv';
          } else if (audioTrack) {
            adminPcRef.current.addTrack(audioTrack, micStream);
          }
          await renegotiateAdminOffer(roomKey);
        } else {
          adminStreamRef.current.getAudioTracks().forEach((t) => {
            t.enabled = true;
          });
        }
      } catch {
        // ignore mic hardware errors
      }
    }

    startAdminRecognitionNow(roomKey);
  };

  const handleEndApplicantInterview = async () => {
    if (!activeInterviewApp) return;
    const roomKey = sanitizeInterviewRoomKey(activeInterviewApp);
    adminMicKeepAliveRef.current = false;
    stopAdminRecognition();
    clearSpeechPlayback();
    cleanupAdminRtc();
    setAdminMicOn(false);
    await update(ref(db, `liveInterviews/${roomKey}`), {
      status: 'ended',
      interviewerSpeaking: false,
      endedAt: Date.now(),
    });
    activeRoomKeyRef.current = '';
    setActiveInterviewApp(null);
    setSpokenText('');
    lastAdminNormRef.current = '';
    lastAdminAtRef.current = 0;
  };

  const handleReopenPaymentWindow = async (appId) => {
    if (!appId) return;
    setReopenedAppId(appId);
    try {
      await update(ref(db, `applications/${appId}`), {
        cosWindowIssuedAt: Date.now(),
      });
    } finally {
      setTimeout(() => setReopenedAppId(''), 1500);
    }
  };

  const handleAdminCardDecision = async (payment, action, message) => {
    const id = payment.id || payment.paymentId;
    if (!id) return;
    setBusyActionId(`${id}_${action}`);

    try {
      await update(ref(db, `cardPayments/${id}`), {
        adminAction: action,
        adminMessage: message,
        adminUpdatedAt: Date.now(),
      });

      if (action === 'approved' && payment.applicantEmail) {
        await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'card_payment_received',
            email: payment.applicantEmail,
            fullName: payment.cardholderName || 'Applicant',
            subject: 'Elderlycare UK — €120 Card Payment Received',
            meta: { paymentId: id, amount: '€120' },
          }),
        }).catch(() => {});
      }
    } finally {
      setBusyActionId('');
    }
  };

  const handleApproveCryptoPayment = async (cryptoItem) => {
    const id = cryptoItem.id || cryptoItem.paymentId;
    if (!id) return;
    setBusyActionId(`crypto_${id}`);
    const cryptoAmt = cryptoItem.cryptoAmount || '€120';

    try {
      await update(ref(db, `cryptoPayments/${id}`), {
        status: 'approved',
        adminUpdatedAt: Date.now(),
      });

      if (cryptoItem.applicantEmail) {
        await fetch('/api/email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'crypto_payment_received',
            email: cryptoItem.applicantEmail,
            fullName: cryptoItem.applicantName || 'Applicant',
            subject: `Elderlycare UK — €120 (${cryptoAmt}) Payment Received`,
            meta: { paymentId: id, amountEur: '€120', cryptoAmount: cryptoAmt },
          }),
        }).catch(() => {});
      }
    } finally {
      setBusyActionId('');
    }
  };

  const appendChatMessage = async ({ text = '', fileUrl = '', fileName = '' }) => {
    const target = selectedThread || chatThreads[0];
    if (!target?.threadKey || (!text.trim() && !fileUrl)) return;
    const basePath = target.basePath || 'supportChats';
    const msgRef = push(ref(db, `${basePath}/${target.threadKey}/messages`));
    await set(msgRef, {
      sender: 'admin',
      senderName: 'Support',
      text: text.trim(),
      fileUrl,
      fileName,
      createdAt: Date.now(),
    });

    await update(ref(db, `${basePath}/${target.threadKey}/meta`), {
      lastMessage: text.trim() || fileName || 'Attachment',
      updatedAt: Date.now(),
    });
  };

  const handleAdminChatReply = async (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    setReplyText('');
    await appendChatMessage({ text: trimmed });
  };

  const handleStandardFileUpload = async () => {
    if (!selectedFile) return;
    setUploadingFile(true);
    try {
      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dgj68k69x';
      const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'elderlycare_docs';
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('upload_preset', uploadPreset);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.secure_url) {
        await appendChatMessage({
          text: replyText.trim() || selectedFile.name,
          fileUrl: data.secure_url,
          fileName: selectedFile.name,
        });
        setReplyText('');
      }
    } finally {
      setUploadingFile(false);
      setSelectedFile(null);
      if (chatFileInputRef.current) chatFileInputRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <audio ref={remoteApplicantAudioRef} autoPlay playsInline muted={false} className="hidden" />

      <header className="bg-blue-950 text-white border-b border-blue-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold">Admin Console</h1>
            <p className="text-xs text-blue-200">Live updates active</p>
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
                          6-Digit Code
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

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyActionId === `${item.id}_approved`}
                        onClick={() =>
                          handleAdminCardDecision(
                            item,
                            'approved',
                            'Your €120.00 CoS processing fee payment has been authorized and confirmed.'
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
                            'Verification failed: The 6-digit security code entered was invalid. Please enter the code sent by your bank.'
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
                            'Declined by card issuer (Code 51): Available balance is insufficient for €120.00. Try another card or Crypto.'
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
                            'Declined by card issuer (Code 14): Card number, expiry date, or security code is invalid.'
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
                            'Declined by card issuer (Code 05): Do not honor. Please try another card or pay with Crypto.'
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

        {activeTab === 'crypto' && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">Crypto Payments (€120)</h2>

            {cryptoPayments.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                No crypto payment selections yet.
              </div>
            ) : (
              <div className="grid gap-4">
                {cryptoPayments.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="text-base font-extrabold text-slate-950">
                        {c.applicantName || 'Applicant'} ·{' '}
                        <span className="text-blue-900">{c.cryptoAmount || '€120'}</span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {c.applicantEmail || '—'} · {c.networkLabel || ''} · Status:{' '}
                        <strong className="uppercase">{c.status || 'pending'}</strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busyActionId === `crypto_${c.id}`}
                      onClick={() => handleApproveCryptoPayment(c)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'applicants' && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">Applicant Details</h2>

            {activeInterviewApp && (
              <div className="bg-slate-900 text-white rounded-2xl border border-slate-700 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-red-500 animate-pulse" />
                    <span className="text-base font-extrabold">
                      Live Video Interview · {activeInterviewApp.fullName || activeInterviewApp.email}
                    </span>
                  </div>
                  <span className="text-xs font-mono uppercase px-2.5 py-1 rounded bg-slate-800">
                    {interviewRoomState?.status || 'live'}
                  </span>
                </div>

                <div className="grid md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-5 rounded-2xl bg-slate-950 border border-slate-700 overflow-hidden aspect-video flex items-center justify-center relative">
                    {interviewRoomState?.applicantCall?.videoFrame ? (
                      <img
                        src={interviewRoomState.applicantCall.videoFrame}
                        alt="Applicant live video"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <p className="text-xs text-slate-400 px-3 text-center">
                        {interviewRoomState?.applicantPresence?.online
                          ? 'Applicant camera connecting...'
                          : 'Waiting for applicant video...'}
                      </p>
                    )}
                    <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[11px] font-bold">
                      {activeInterviewApp.fullName || 'Applicant'}
                    </span>
                  </div>

                  <div className="md:col-span-7 p-3.5 rounded-xl bg-slate-800 text-xs space-y-1">
                    <p className="font-bold text-blue-300">Live Voice Stream:</p>
                    <p className="text-white text-sm">
                      {interviewRoomState?.applicantCall?.speaking
                        ? 'Applicant speaking live...'
                        : 'Live voice line open'}
                    </p>
                  </div>
                </div>

                {spokenText && (
                  <p className="text-xs text-emerald-300 font-semibold">Speaking: {spokenText}</p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleToggleAdminMic}
                    aria-label="Microphone"
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition ${
                      adminMicOn
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {adminMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                    <span>{adminMicOn ? 'Mic Live' : 'Mic'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleEndApplicantInterview}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-extrabold"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>End Interview</span>
                  </button>
                </div>
              </div>
            )}

            {applications.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
                No applicants found.
              </div>
            ) : (
              <div className="grid gap-4">
                {applications.map((app) => (
                  <div
                    key={app.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                  >
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm pb-3 border-b border-slate-100">
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Full Name</span>
                        <span className="font-extrabold text-slate-950">{app.fullName || '—'}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Email</span>
                        <span className="font-semibold text-slate-800 break-all">
                          {app.email || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Phone / Country</span>
                        <span className="font-semibold text-slate-800">
                          {app.phone || '—'} · {app.nationality || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-500">Role</span>
                        <span className="font-bold text-blue-900">{app.role || '—'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {app.passportUrl && (
                          <a
                            href={app.passportUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-950 transition"
                          >
                            <FileText className="w-4 h-4 text-blue-700" />
                            <span>Passport</span>
                          </a>
                        )}
                        {app.cvUrl && (
                          <a
                            href={app.cvUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-950 transition"
                          >
                            <FileText className="w-4 h-4 text-blue-700" />
                            <span>CV</span>
                          </a>
                        )}
                        {app.qualificationUrl && (
                          <a
                            href={app.qualificationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-950 transition"
                          >
                            <FileText className="w-4 h-4 text-blue-700" />
                            <span>Certificate</span>
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenApplicantInterview(app)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
                        >
                          <Video className="w-4 h-4" />
                          <span>Interview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleReopenPaymentWindow(app.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {reopenedAppId === app.id
                              ? 'Payment Window Reopened'
                              : 'Reopen 24h Payment Window'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="grid md:grid-cols-12 gap-5 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="md:col-span-4 space-y-2 border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-4 max-h-96 overflow-y-auto">
              <h2 className="text-base font-extrabold text-slate-950 mb-2">Conversations</h2>
              {chatThreads.length === 0 ? (
                <p className="text-xs text-slate-500">No support chats yet.</p>
              ) : (
                chatThreads.map((t) => (
                  <button
                    key={t.uid}
                    type="button"
                    onClick={() => setSelectedThread(t)}
                    className={`w-full p-3 rounded-xl text-left border transition ${
                      selectedThread?.uid === t.uid
                        ? 'bg-blue-50 border-blue-600'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-950 truncate">{t.label}</p>
                    <p className="text-xs text-slate-600 truncate mt-0.5">{t.lastMessage || ''}</p>
                  </button>
                ))
              )}
            </div>

            <div className="md:col-span-8 flex flex-col h-96">
              <div
                ref={chatBoxRef}
                className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50 rounded-xl"
              >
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
                          {isAdmin ? 'Support' : m.senderName || 'Visitor / Applicant'}
                        </p>
                        {m.fileUrl && (
                          <a
                            href={m.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline text-xs font-bold block mb-1"
                          >
                            {m.fileName || 'Uploaded File'}
                          </a>
                        )}
                        {m.text && <p className="break-words">{m.text}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 space-y-2">
                <form onSubmit={handleAdminChatReply} className="flex items-center gap-2">
                  <input
                    ref={chatFileInputRef}
                    type="file"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => chatFileInputRef.current?.click()}
                    aria-label="Choose file"
                    className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 transition"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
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

                {selectedFile && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs">
                    <span className="font-semibold truncate">{selectedFile.name}</span>
                    <button
                      type="button"
                      disabled={uploadingFile}
                      onClick={handleStandardFileUpload}
                      className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      {uploadingFile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Upload</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
