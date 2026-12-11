'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, push, onValue, set } from 'firebase/database';
import { db } from '@/lib/firebase';
import { Send, Paperclip, FileText, Loader2 } from 'lucide-react';

const MSG_TEMPORARY_ISSUE =
  "We couldn't verify your application right now. Please try again in a moment or message 24/7 Live Support.";

export default function FullPageSupportPage() {
  const [sessionId, setSessionId] = useState('');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    let sid = '';
    try {
      sid = localStorage.getItem('ecuk_chat_session_id') || '';
      if (!sid) {
        sid = `visitor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        localStorage.setItem('ecuk_chat_session_id', sid);
      }
    } catch {
      sid = `visitor_${Date.now()}`;
    }
    setSessionId(sid);
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    const msgsRef = ref(db, `chats/${sessionId}/messages`);
    const unsub = onValue(
      msgsRef,
      (snap) => {
        const val = snap.val();
        if (!val) {
          setMessages([]);
          return;
        }
        const list = Object.entries(val)
          .map(([id, item]) => ({ id, ...item }))
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setMessages(list);
      },
      () => {
        setErrorMsg(MSG_TEMPORARY_ISSUE);
      }
    );
    return () => unsub();
  }, [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (payload) => {
    if (!sessionId) return;
    setErrorMsg('');
    setSending(true);
    try {
      const isFirstMessage = messages.filter((m) => m.sender === 'visitor').length === 0;
      const now = Date.now();
      const visitorLabel = `Visitor ${sessionId.slice(-5).toUpperCase()}`;

      await set(ref(db, `chats/${sessionId}/meta`), {
        sessionId,
        visitorLabel,
        lastMessage: payload.text || payload.fileName || 'Attachment',
        updatedAt: now,
      });

      await push(ref(db, `chats/${sessionId}/messages`), {
        sender: 'visitor',
        text: payload.text || '',
        fileUrl: payload.fileUrl || '',
        fileName: payload.fileName || '',
        createdAt: now,
      });

      if (isFirstMessage) {
        try {
          await fetch('/api/notify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventType: 'first_chat_message',
              sessionId,
              visitorLabel,
              text: payload.text || '',
              fileUrl: payload.fileUrl || '',
              fileName: payload.fileName || '',
            }),
          });
        } catch {
          // Non-blocking notification
        }
      }

      setText('');
    } catch {
      setErrorMsg(MSG_TEMPORARY_ISSUE);
    } finally {
      setSending(false);
    }
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending || uploading) return;
    await sendMessage({ text: text.trim() });
  };

  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file || sending || uploading) return;
    setErrorMsg('');
    setUploading(true);
    try {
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
      if (!res.ok || !data.secure_url) {
        throw new Error(data?.error?.message || MSG_TEMPORARY_ISSUE);
      }
      await sendMessage({
        text: text.trim() || file.name,
        fileUrl: data.secure_url,
        fileName: file.name,
      });
    } catch {
      setErrorMsg(MSG_TEMPORARY_ISSUE);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section className="min-h-[calc(100vh-140px)] flex flex-col bg-slate-50">
      <div className="bg-blue-950 text-white px-4 sm:px-8 py-4 border-b border-blue-900">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-extrabold">Live Support</h1>
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            Online
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-5xl mx-auto space-y-3">
          {messages.map((m) => {
            const isVisitor = m.sender === 'visitor';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isVisitor ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-3 text-base shadow-sm ${
                    isVisitor
                      ? 'bg-blue-700 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                  }`}
                >
                  {m.text && <p className="leading-relaxed break-words">{m.text}</p>}
                  {m.fileUrl && (
                    <a
                      href={m.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`mt-2 inline-flex items-center gap-2 text-sm font-semibold underline ${
                        isVisitor ? 'text-blue-100' : 'text-blue-700'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>{m.fileName || 'Attached File'}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}

          {errorMsg && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-base text-red-800 font-medium">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="bg-white border-t border-slate-200 px-3 sm:px-8 py-3.5 sticky bottom-0">
        <form
          onSubmit={handleTextSubmit}
          className="max-w-5xl mx-auto flex items-center gap-2 sm:gap-3"
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileAttach}
            className="hidden"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || sending}
            aria-label="Upload file"
            className="p-3 sm:px-4 sm:py-3.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 transition shrink-0"
          >
            {uploading ? (
              <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
            ) : (
              <Paperclip className="w-5 h-5" />
            )}
          </button>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message..."
            className="min-w-0 flex-1 px-3.5 sm:px-4 py-3 sm:py-3.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          <button
            type="submit"
            disabled={!text.trim() || sending || uploading}
            aria-label="Send message"
            className="px-4 sm:px-6 py-3 sm:py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold disabled:opacity-50 transition flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            <span>Send</span>
          </button>
        </form>
      </div>
    </section>
  );
}
