'use client';

import { useState, useEffect, useRef } from 'react';
import { ref, push, onValue, set } from 'firebase/database';
import { db, formatFirebaseError } from '@/lib/firebase';
import { MessageCircle, X, Send, Paperclip, FileText, Loader2 } from 'lucide-react';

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
      const now = Date.now();
      await set(ref(db, `chats/${sessionId}/meta`), {
        sessionId,
        visitorLabel: `Visitor ${sessionId.slice(-5).toUpperCase()}`,
        lastMessage: payload.text || payload.fileName || 'Attachment sent',
        updatedAt: now,
      });
      await push(ref(db, `chats/${sessionId}/messages`), {
        sender: 'visitor',
        text: payload.text || '',
        fileUrl: payload.fileUrl || '',
        fileName: payload.fileName || '',
        createdAt: now,
      });
      setText('');
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
    } finally {
      setSending(false);
    }
  };

  const handleTextSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    await sendMessage({ text: text.trim() });
  };

  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
        text: text.trim() || `Attached file: ${file.name}`,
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
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-3 px-5 py-3.5 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-xl border border-blue-500 transition"
        >
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400" />
          </span>
          <MessageCircle className="w-6 h-6" />
          <span className="text-base font-bold">24/7 Live Support</span>
        </button>
      ) : (
        <div className="w-[92vw] max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-[520px]">
          <div className="bg-blue-900 text-white px-5 py-4 flex items-center justify-between">
            <div>
              <p className="text-base font-bold">Elderlycare UK Recruitment Desk</p>
              <p className="text-sm text-blue-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                Online · Instant Support & Document Desk
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support chat"
              className="p-2 rounded-lg hover:bg-blue-800 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
            <div className="bg-white border border-blue-100 rounded-2xl p-3.5 text-base text-slate-800 shadow-sm">
              Welcome to <strong>Elderlycare UK</strong>. Ask any question about vacancies, Certificate of Sponsorship (CoS), or attach documents directly below.
            </div>

            {messages.map((m) => {
              const isVisitor = m.sender === 'visitor';
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isVisitor ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-base shadow-sm ${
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
                        <span>{m.fileName || 'View Attached Document'}</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-medium">
                {errorMsg}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleTextSubmit} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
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
              title="Attach document or image"
              aria-label="Attach document or image"
              className="p-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 transition shrink-0"
            >
              {uploading ? <Loader2 className="w-5 h-5 animate-spin text-blue-700" /> : <Paperclip className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type your message..."
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <button
              type="submit"
              disabled={!text.trim() || sending || uploading}
              aria-label="Send message"
              className="p-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-50 transition shrink-0"
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
