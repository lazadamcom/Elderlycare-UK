"use client";

import { useState, useEffect, useRef } from "react";
import { MessageSquare, X, Send, Clock, ShieldCheck } from "lucide-react";
import { db } from "@/lib/firebase";
import { ref, push, onValue, set } from "firebase/database";

const BRITISH_SPECIALISTS = [
  {
    id: "margaret-evans",
    name: "Margaret Evans",
    role: "Senior Care Recruitment Advisor",
    avatar: "https://randomuser.me/api/portraits/women/68.jpg",
    office: "London • 24/7 Desk",
  },
  {
    id: "arthur-pendelton",
    name: "Arthur Pendelton",
    role: "UK CoS & Visa Compliance Specialist",
    avatar: "https://randomuser.me/api/portraits/men/72.jpg",
    office: "Manchester • 24/7 Desk",
  },
  {
    id: "eleanor-hughes",
    name: "Eleanor Hughes",
    role: "Nursing & Elderly Placement Lead",
    avatar: "https://randomuser.me/api/portraits/women/79.jpg",
    office: "Birmingham • 24/7 Desk",
  },
  {
    id: "graham-whitaker",
    name: "Graham Whitaker",
    role: "Senior Candidate Onboarding Officer",
    avatar: "https://randomuser.me/api/portraits/men/83.jpg",
    office: "Leeds • 24/7 Desk",
  },
];

export default function LiveChat() {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [visitorName, setVisitorName] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [connecting, setConnecting] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [agent, setAgent] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    let existingId = localStorage.getItem("ecuk_chat_session");
    if (!existingId) {
      existingId = "chat_" + Math.random().toString(36).substring(2, 10);
      localStorage.setItem("ecuk_chat_session", existingId);
    }
    setSessionId(existingId);

    const savedAgent = localStorage.getItem("ecuk_chat_agent");
    if (savedAgent) {
      setAgent(JSON.parse(savedAgent));
    }

    const savedName = localStorage.getItem("ecuk_chat_name");
    if (savedName) {
      setVisitorName(savedName);
    }
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    const chatRef = ref(db, `chats/${sessionId}/messages`);
    const unsub = onValue(chatRef, (snap) => {
      const data = snap.val();
      if (data) {
        const list = Object.entries(data).map(([id, val]) => ({ id, ...val }));
        list.sort((a, b) => a.timestamp - b.timestamp);
        setMessages(list);
      } else {
        setMessages([]);
      }
    });
    return () => unsub();
  }, [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, countdown, open]);

  // Countdown handler for first message handoff
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const picked =
        BRITISH_SPECIALISTS[Math.floor(Math.random() * BRITISH_SPECIALISTS.length)];
      setAgent(picked);
      localStorage.setItem("ecuk_chat_agent", JSON.stringify(picked));
      setConnecting(false);
      setCountdown(null);

      set(ref(db, `chats/${sessionId}/meta`), {
        sessionId,
        visitorName: visitorName || "Site Visitor",
        agent: picked,
        updatedAt: Date.now(),
        status: "live",
      });

      push(ref(db, `chats/${sessionId}/messages`), {
        sender: "agent",
        agentName: picked.name,
        text: `Hello${visitorName ? ` ${visitorName}` : ""}, I'm ${picked.name} (${picked.role}) at Elderlycare UK. How can I assist you with your UK care/nursing application or CoS sponsorship today?`,
        timestamp: Date.now(),
      });
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, sessionId, visitorName]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || !sessionId || connecting) return;

    if (visitorName) {
      localStorage.setItem("ecuk_chat_name", visitorName);
    }

    const isFirstMessage = messages.length === 0 && !agent;

    await push(ref(db, `chats/${sessionId}/messages`), {
      sender: "visitor",
      visitorName: visitorName || "Applicant / Visitor",
      text: trimmed,
      timestamp: Date.now(),
    });

    await set(ref(db, `chats/${sessionId}/meta`), {
      sessionId,
      visitorName: visitorName || "Applicant / Visitor",
      agent: agent || null,
      lastMessage: trimmed,
      updatedAt: Date.now(),
      unreadAdmin: true,
    });

    setInput("");

    if (isFirstMessage) {
      const randomSeconds = Math.floor(Math.random() * 4) + 4; // 4 to 7 seconds
      setConnecting(true);
      setCountdown(randomSeconds);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-3 bg-[#002664] hover:bg-[#005EB8] text-white px-4 py-3 rounded-full shadow-xl border-2 border-white transition transform hover:scale-105"
        >
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-400"></span>
          </span>
          <MessageSquare className="w-5 h-5" />
          <div className="text-left leading-tight">
            <span className="block text-xs font-bold">24/7 Live Support</span>
            <span className="block text-[10px] text-sky-200">Elderlycare UK</span>
          </div>
        </button>
      ) : (
        <div className="w-[92vw] max-w-[370px] h-[520px] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          {/* Chat Header */}
          <div className="bg-[#002664] text-white p-3.5 flex items-center justify-between">
            {agent ? (
              <div className="flex items-center gap-2.5">
                <img
                  src={agent.avatar}
                  alt={agent.name}
                  className="w-10 h-10 rounded-full object-cover border-2 border-emerald-400"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm">{agent.name}</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <p className="text-[11px] text-sky-200">{agent.role}</p>
                  <p className="text-[10px] text-emerald-300">{agent.office}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#005EB8] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="block font-bold text-sm">
                    Elderlycare UK Support
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-emerald-300">
                    <Clock className="w-3 h-3" /> Available 24 Hours • Live Desk
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white"
              aria-label="Close chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Optional Name Bar before first message */}
          {messages.length === 0 && (
            <div className="bg-[#E8F1FA] px-3.5 py-2 border-b border-blue-100">
              <input
                type="text"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Your name (optional before chatting)"
                className="w-full text-xs bg-white px-2.5 py-1.5 rounded border border-blue-200 text-slate-800 focus:outline-none focus:border-[#005EB8]"
              />
            </div>
          )}

          {/* Messages Body */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#F4F7FA]">
            <div className="text-center text-[11px] text-slate-500 bg-white/80 rounded-lg p-2 border border-slate-200/70">
              24-Hour Elderlycare UK Support Desk • Ask about UK care/nursing roles, required documents, or Certificate of Sponsorship (CoS).
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col max-w-[82%] ${
                  m.sender === "visitor"
                    ? "ml-auto items-end"
                    : "mr-auto items-start"
                }`}
              >
                {m.sender === "agent" && m.agentName && (
                  <span className="text-[10px] font-semibold text-[#002664] mb-0.5 px-1">
                    {m.agentName} • Elderlycare UK
                  </span>
                )}
                <div
                  className={`px-3.5 py-2 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-sm ${
                    m.sender === "visitor"
                      ? "bg-[#005EB8] text-white rounded-br-sm"
                      : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {/* Countdown Banner */}
            {connecting && countdown !== null && (
              <div className="bg-[#002664] text-white text-xs rounded-xl p-3 text-center shadow">
                <p className="font-semibold">
                  Directing you to a live Elderlycare UK support specialist...
                </p>
                <p className="text-sky-200 mt-1">
                  Connecting in <span className="font-bold text-white">{countdown}s</span>
                </p>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSend}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message..."
              disabled={connecting}
              className="flex-1 text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#005EB8] disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={connecting || !input.trim()}
              className="p-2.5 rounded-xl bg-[#002664] hover:bg-[#005EB8] disabled:opacity-40 text-white transition"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
      }
