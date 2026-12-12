'use client';

import { useState, useEffect, useRef } from 'react';
import { MessageCircle, X, Send, UserCheck } from 'lucide-react';

const SUPPORT_AGENTS = [
  { id: 'elizabeth', name: 'Elizabeth', photo: '/Elderlycarevid/Elizabeth.jpg' },
  { id: 'meyer', name: 'Meyer', photo: '/Elderlycarevid/Meyer.jpg' },
  { id: 'joyce', name: 'Joyce', photo: '/Elderlycarevid/Joyce.jpg' },
  { id: 'rosette', name: 'Rosevette', photo: '/Elderlycarevid/Rosevette.jpg' },
  { id: 'mary', name: 'Mary', photo: '/Elderlycarevid/Mary.jpg' },
];

export default function LiveSupportWidget() {
  const [open, setOpen] = useState(false);
  const [assignedAgent, setAssignedAgent] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState([]);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!open || assignedAgent) return;

    setAssigning(true);
    setMessages([
      {
        id: 'assigning-notice',
        sender: 'system',
        text: 'A live support agent will be assigned to you shortly.',
      },
    ]);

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
      // ignore storage errors
    }

    const timer = setTimeout(() => {
      setAssignedAgent(chosen);
      setAssigning(false);
      setMessages([
        {
          id: 'assigning-notice',
          sender: 'system',
          text: 'A live support agent will be assigned to you shortly.',
        },
        {
          id: `welcome-${chosen.id}`,
          sender: 'agent',
          agent: chosen,
          text: `Hello, I'm ${chosen.name} from Elderlycare UK Live Support. How can I help with your application or portal today?`,
        },
      ]);
    }, 900);

    return () => clearTimeout(timer);
  }, [open, assignedAgent]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const handleSend = (e) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text) return;

    const activeAgent = assignedAgent || SUPPORT_AGENTS[0];
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text },
      {
        id: `a-${Date.now() + 1}`,
        sender: 'agent',
        agent: activeAgent,
        text: `Thank you for your message. ${activeAgent.name} has logged your query for our recruitment team.`,
      },
    ]);
    setInputText('');
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-blue-900 hover:bg-blue-800 text-white text-sm font-bold shadow-lg transition whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>24/7 Live Support</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2.5rem)] max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[78vh]">
          {/* Header with Assigned Agent */}
          <div className="bg-blue-950 text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {assignedAgent ? (
                <img
                  src={assignedAgent.photo}
                  alt={assignedAgent.name}
                  className="w-10 h-10 rounded-full object-cover border border-blue-300 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-blue-800 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5 text-blue-200" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold truncate">
                  {assignedAgent ? assignedAgent.name : 'Assigning Live Agent...'}
                </p>
                <p className="text-xs text-blue-200 truncate">
                  {assignedAgent ? 'Elderlycare UK Support Agent' : 'Connecting shortly'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close live support chat"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Area */}
          <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-slate-50 min-h-[240px]">
            {messages.map((msg) => {
              if (msg.sender === 'system') {
                return (
                  <div
                    key={msg.id}
                    className="text-center text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2"
                  >
                    {msg.text}
                  </div>
                );
              }
              if (msg.sender === 'agent') {
                const agentInfo = msg.agent || assignedAgent || SUPPORT_AGENTS[0];
                return (
                  <div key={msg.id} className="flex items-start gap-2.5">
                    <img
                      src={agentInfo.photo}
                      alt={agentInfo.name}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                    />
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 max-w-[82%] shadow-2xs">
                      <p className="text-[11px] font-bold text-blue-900 mb-0.5">{agentInfo.name}</p>
                      <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                );
              }
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-blue-700 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 max-w-[82%]">
                    <p className="text-xs sm:text-sm leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              );
            })}
            {assigning && (
              <p className="text-xs text-slate-500 text-center">Matching you with an agent...</p>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input Box */}
          <form
            onSubmit={handleSend}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Type your message..."
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              aria-label="Send message"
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
