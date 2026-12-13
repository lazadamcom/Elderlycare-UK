'use client';

import { useState, useEffect, useRef } from 'react';
import { MessageCircle, ChevronDown, Send, UserCheck, Paperclip, FileText } from 'lucide-react';
import { ref, onValue, push, set, update } from 'firebase/database';
import { auth, db } from '@/lib/firebase';

const SUPPORT_AGENTS = [
  { id: 'elizabeth', name: 'Elizabeth', photo: '/Elderlycarevid/Elizabeth.jpg' },
  { id: 'meyer', name: 'Meyer', photo: '/Elderlycarevid/Meyer.jpg' },
  { id: 'joyce', name: 'Joyce', photo: '/Elderlycarevid/Joyce.jpg' },
  { id: 'rosette', name: 'Rosevette', photo: '/Elderlycarevid/Rosevette.jpg' },
  { id: 'mary', name: 'Mary', photo: '/Elderlycarevid/Mary.jpg' },
];

function resolveThreadId() {
  const currentUser = auth?.currentUser;
  const emailPart = currentUser?.email
    ? `user_${currentUser.email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`
    : null;
  try {
    if (emailPart) {
      localStorage.setItem('ecuk_support_thread_id', emailPart);
      return emailPart;
    }
    const existing = localStorage.getItem('ecuk_support_thread_id');
    if (existing) return existing;
    const created = `visitor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem('ecuk_support_thread_id', created);
    return created;
  } catch {
    return emailPart || `visitor_${Date.now()}`;
  }
}

async function uploadChatAttachment(file) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dgj68k69x';
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'elderlycare_docs';
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: 'POST',
    body: fd,
  });
  const data = await res.json();
  return res.ok && data.secure_url ? data.secure_url : '';
}

export default function LiveSupportWidget() {
  const [open, setOpen] = useState(false);
  const [threadId, setThreadId] = useState('');
  const [assignedAgent, setAssignedAgent] = useState(null);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    setThreadId(resolveThreadId());
  }, []);

  useEffect(() => {
    if (!open || !threadId) return;

    let savedAgent = null;
    try {
      const savedId = localStorage.getItem('ecuk_assigned_support_agent');
      if (savedId) {
        savedAgent = SUPPORT_AGENTS.find((a) => a.id === savedId) || null;
      }
    } catch {
      savedAgent = null;
    }

    const chosen = savedAgent || SUPPORT_AGENTS[Math.floor(Math.random() * SUPPORT_AGENTS.length)];
    try {
      localStorage.setItem('ecuk_assigned_support_agent', chosen.id);
    } catch {
      // ignore
    }

    setAssignedAgent(chosen);
    const userEmail = auth?.currentUser?.email || '';
    update(ref(db, `supportThreads/${threadId}`), {
      threadId,
      category: userEmail ? 'applicant' : 'visitor',
      visitorLabel: userEmail || `Visitor (${threadId.slice(-6)})`,
      visitorEmail: userEmail,
      agentId: chosen.id,
      agentName: chosen.name,
      agentPhoto: chosen.photo,
      updatedAt: Date.now(),
    }).catch(() => {});

    const chatRef = ref(db, `chats/${threadId}/messages`);
    const unsub = onValue(chatRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val)
        .map(([id, msg]) => ({ id, ...msg }))
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      setMessages(list);
    });

    return () => unsub();
  }, [open, threadId]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, open]);

  const sendMessageRecord = async ({ text = '', attachmentUrl = '', attachmentName = '' }) => {
    const activeThread = threadId || resolveThreadId();
    if (!threadId) setThreadId(activeThread);
    const activeAgent = assignedAgent || SUPPORT_AGENTS[0];
    const senderEmail = auth?.currentUser?.email || '';

    await push(ref(db, `chats/${activeThread}/messages`), {
      sender: senderEmail ? 'applicant' : 'visitor',
      senderEmail,
      agentName: activeAgent.name,
      agentPhoto: activeAgent.photo,
      text,
      attachmentUrl,
      attachmentName,
      createdAt: Date.now(),
    });

    await set(ref(db, `supportThreads/${activeThread}`), {
      threadId: activeThread,
      category: senderEmail ? 'applicant' : 'visitor',
      visitorLabel: senderEmail || `Visitor (${activeThread.slice(-6)})`,
      visitorEmail: senderEmail,
      agentId: activeAgent.id,
      agentName: activeAgent.name,
      agentPhoto: activeAgent.photo,
      lastMessage: text || `Uploaded: ${attachmentName || 'Attachment'}`,
      updatedAt: Date.now(),
    });
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;
    setInputText('');
    await sendMessageRecord({ text });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadChatAttachment(file);
      if (url) {
        await sendMessageRecord({
          text: inputText.trim(),
          attachmentUrl: url,
          attachmentName: file.name,
        });
        setInputText('');
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setThreadId(resolveThreadId());
            setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-blue-900 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold shadow-md transition whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Live Support</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-1.5rem)] max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
          <div className="bg-blue-950 text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {assignedAgent ? (
                <img
                  src={assignedAgent.photo}
                  alt={assignedAgent.name}
                  className="w-8 h-8 rounded-full object-cover border border-blue-300 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-800 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 text-blue-200" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">
                  {assignedAgent ? assignedAgent.name : 'Support'}
                </p>
                <p className="text-xs text-blue-200 truncate">
                  {assignedAgent ? 'Assigned Agent' : 'Assigning'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold shrink-0 whitespace-nowrap"
            >
              <span>Hide</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-2.5 bg-slate-50 max-h-64 overflow-y-auto flex flex-col justify-end">
            {assignedAgent && (
              <div className="flex items-start gap-2">
                <img
                  src={assignedAgent.photo}
                  alt={assignedAgent.name}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                />
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3 py-2 text-sm text-slate-800">
                  <span className="font-bold text-blue-900 block text-xs">
                    {assignedAgent.name}
                  </span>
                  Hello, I&apos;m {assignedAgent.name}. How can I help?
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isAgent = msg.sender === 'admin' || msg.sender === 'agent';
              const body = (
                <div className="space-y-1.5">
                  {msg.text && <p>{msg.text}</p>}
                  {msg.attachmentUrl && (
                    <a
                      href={msg.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs underline font-semibold break-all"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>{msg.attachmentName || 'Uploaded File'}</span>
                    </a>
                  )}
                </div>
              );

              if (isAgent) {
                const agent = assignedAgent || SUPPORT_AGENTS[0];
                return (
                  <div key={msg.id} className="flex items-start gap-2">
                    <img
                      src={msg.agentPhoto || agent.photo}
                      alt={msg.agentName || agent.name}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                    />
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3 py-2 text-sm text-slate-800 max-w-[82%]">
                      <span className="font-bold text-blue-900 block text-xs">
                        {msg.agentName || agent.name}
                      </span>
                      {body}
                    </div>
                  </div>
                );
              }
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-blue-700 text-white rounded-2xl rounded-tr-sm px-3 py-2 text-sm max-w-[82%]">
                    {body}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload file"
              className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 transition shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              aria-label="Send"
              className="p-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white transition shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
