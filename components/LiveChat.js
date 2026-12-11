'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ref, push, onValue, set } from 'firebase/database';
import { db, formatFirebaseError } from '@/lib/firebase';
import { MessageCircle, X, Send, Paperclip, FileText, Loader2, Maximize2 } from 'lucide-react';

export default function LiveChat() {
  const [open, setOpen] = useState(false);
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
      (err) => {
        setErrorMsg(formatFirebaseError(err));
      }
    );
    return () => unsub();
  }, [sessionId]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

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
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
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
        throw new Error(data?.error?.message || 'File upload failed. Please try again.');
      }
      await sendMessage({
        text: text.trim() || file.name,
        fileUrl: data.secure_url,
        fileName: file.name,
      });
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 px-4 py-3 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-xl border border-blue-500 transition"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="text-base font-bold">Live Support</span>
        </button>
      ) : (
        <div className="w-[94vw] max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-[480px]">
          <div className="bg-blue-900 text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <span className="text-base font-bold">Live Support</span>
            <div className="flex items-center gap-1">
              <Link
                href="/support"
                onClick={() => setOpen(false)}
                title="Open full page"
                aria-label="Open full page"
                className="p-2 rounded-lg hover:bg-blue-800 text-white"
              >
                <Maximize2 className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="p-2 rounded-lg hover:bg-blue-800 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50">
            {messages.map((m) => {
              const isVisitor = m.sender === 'visitor';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isVisitor ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-base shadow-sm ${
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
                        className={`mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold underline ${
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
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 font-medium">
                {errorMsg}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleTextSubmit}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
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
              className="p-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 transition shrink-0"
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
              className="min-w-0 flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <button
              type="submit"
              disabled={!text.trim() || sending || uploading}
              aria-label="Send message"
              className="px-3.5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold disabled:opacity-50 transition flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Send</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
