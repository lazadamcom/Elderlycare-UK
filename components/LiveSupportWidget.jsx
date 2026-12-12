'use client';

import { useState, useEffect } from 'react';
import { MessageCircle, ChevronDown, Send, UserCheck } from 'lucide-react';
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
      sessionStorage.setItem('ecuk_support_thread_id', emailPart);
      return emailPart;
    }
    const existing = sessionStorage.getItem('ecuk_support_thread_id');
    if (existing) return existing;
    const created = `visitor_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    sessionStorage.setItem('ecuk_support_thread_id', created);
    return created;
  } catch {
    return emailPart || `visitor_${Date.now()}`;
  }
}

export default function LiveSupportWidget() {
  const [open, setOpen] = useState(false);
  const [threadId, setThreadId] = useState('');
  const [assignedAgent, setAssignedAgent] = useState(null);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    setThreadId(resolveThreadId());
  }, []);

  useEffect(() => {
    if (!open || !threadId) return;

    let savedAgent = null;
    try {
      const savedId = sessionStorage.getItem('ecuk_assigned_support_agent');
      if (savedId) {
        savedAgent = SUPPORT_AGENTS.find((a) => a.id === savedId) || null;
      }
    } catch {
      savedAgent = null;
    }

    const chosen =
      savedAgent || SUPPORT_AGENTS[Math.floor(Math.random() * SUPPORT_AGENTS.length)];

    try {
      sessionStorage.setItem('ecuk_assigned_support_agent', chosen.id);
    } catch {
      // ignore
    }

    const timer = setTimeout(async () => {
      setAssignedAgent(chosen);
      const userEmail = auth?.currentUser?.email || '';
      try {
        await set(ref(db, `supportThreads/${threadId}`), {
          threadId,
          category: userEmail ? 'applicant' : 'visitor',
          visitorLabel: userEmail || `Visitor (${threadId.slice(-6)})`,
          visitorEmail: userEmail,
          agentId: chosen.id,
          agentName: chosen.name,
          agentPhoto: chosen.photo,
          updatedAt: Date.now(),
        });
      } catch {
        // ignore
      }
    }, 500);

    const chatRef = ref(db, `chats/${threadId}/messages`);
    const unsub = onValue(chatRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([id, msg]) => ({ id, ...msg }));
      setMessages(list);
    });

    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [open, threadId]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || !threadId) return;

    const activeAgent = assignedAgent || SUPPORT_AGENTS[0];
    const senderEmail = auth?.currentUser?.email || '';
    setInputText('');

    try {
      await push(ref(db, `chats/${threadId}/messages`), {
        sender: senderEmail ? 'applicant' : 'visitor',
        senderEmail,
        agentName: activeAgent.name,
        agentPhoto: activeAgent.photo,
        text,
        createdAt: Date.now(),
      });

      await update(ref(db, `supportThreads/${threadId}`), {
        threadId,
        category: senderEmail ? 'applicant' : 'visitor',
        visitorLabel: senderEmail || `Visitor (${threadId.slice(-6)})`,
        visitorEmail: senderEmail,
        agentId: activeAgent.id,
        agentName: activeAgent.name,
        agentPhoto: activeAgent.photo,
        lastMessage: text,
        updatedAt: Date.now(),
      });
    } catch {
      // ignore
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
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-md transition whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Live Support</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-1.5rem)] max-w-xs bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
          <div className="bg-blue-950 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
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
                <p className="text-xs font-extrabold truncate">
                  {assignedAgent ? assignedAgent.name : 'Live Support'}
                </p>
                <p className="text-[11px] text-blue-200 truncate">
                  {assignedAgent ? 'Assigned Agent' : 'Assigning shortly'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold shrink-0"
            >
              <span>Collapse</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>

          <div className="p-3 space-y-2 bg-slate-50">
            <div className="text-center text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
              A live support agent will be assigned to you shortly.
            </div>

            {assignedAgent && (
              <div className="flex items-start gap-2">
                <img
                  src={assignedAgent.photo}
                  alt={assignedAgent.name}
                  className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                />
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-2.5 py-1.5 text-xs text-slate-800">
                  <span className="font-bold text-blue-900 block text-[11px]">
                    {assignedAgent.name}
                  </span>
                  Hello, I&apos;m {assignedAgent.name}. How can I help?
                </div>
              </div>
            )}

            {messages.slice(-5).map((msg) => {
              const isAgent = msg.sender === 'admin' || msg.sender === 'agent';
              if (isAgent) {
                const agent = assignedAgent || SUPPORT_AGENTS[0];
                return (
                  <div key={msg.id} className="flex items-start gap-2">
                    <img
                      src={msg.agentPhoto || agent.photo}
                      alt={msg.agentName || agent.name}
                      className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                    />
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-2.5 py-1.5 text-xs text-slate-800 max-w-[82%]">
                      <span className="font-bold text-blue-900 block text-[11px]">
                        {msg.agentName || agent.name}
                      </span>
                      {msg.text}
                    </div>
                  </div>
                );
              }
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-blue-700 text-white rounded-2xl rounded-tr-sm px-2.5 py-1.5 text-xs max-w-[82%]">
                    {msg.text}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSend}
            className="p-2 bg-white border-t border-slate-200 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="p-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white transition shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
