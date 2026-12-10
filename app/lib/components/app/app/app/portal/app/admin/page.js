"use client";

import { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { ref, onValue, update, push } from "firebase/database";
import {
  FileText,
  MessageSquare,
  Send,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";

const STAGE_OPTIONS = [
  { stage: 1, label: "Application Received — Automated Screening" },
  { stage: 2, label: "Document Verification in Progress" },
  { stage: 3, label: "Employer / Care Home Matching" },
  { stage: 4, label: "Interview Scheduled" },
  { stage: 5, label: "CoS & Offer Issued" },
];

export default function AdminDeskPage() {
  const [tab, setTab] = useState("applications"); // "applications" | "chats"
  const [applications, setApplications] = useState([]);
  const [chats, setChats] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [statusBanner, setStatusBanner] = useState("");

  useEffect(() => {
    const appsRef = ref(db, "applications");
    const unsubApps = onValue(appsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setApplications([]);
        return;
      }
      const list = Object.values(val);
      list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      setApplications(list);
    });

    const chatsRef = ref(db, "chats");
    const unsubChats = onValue(chatsRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setChats([]);
        return;
      }
      const list = Object.entries(val).map(([sessionId, obj]) => ({
        sessionId,
        ...(obj.meta || {}),
      }));
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setChats(list);
      if (!selectedSessionId && list.length > 0) {
        setSelectedSessionId(list[0].sessionId);
      }
    });

    return () => {
      unsubApps();
      unsubChats();
    };
  }, [selectedSessionId]);

  useEffect(() => {
    if (!selectedSessionId) {
      setChatMessages([]);
      return;
    }
    const msgRef = ref(db, `chats/${selectedSessionId}/messages`);
    const unsub = onValue(msgRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setChatMessages([]);
        return;
      }
      const list = Object.entries(val).map(([id, m]) => ({ id, ...m }));
      list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      setChatMessages(list);
    });
    return () => unsub();
  }, [selectedSessionId]);

  const handleUpdateApplication = async (app, nextStage, nextNote) => {
    const stageObj =
      STAGE_OPTIONS.find((s) => s.stage === Number(nextStage)) || STAGE_OPTIONS[0];
    const patch = {
      statusStage: stageObj.stage,
      statusLabel: stageObj.label,
      adminNote: nextNote,
      updatedAt: Date.now(),
    };

    if (app.id) {
      await update(ref(db, `applications/${app.id}`), patch);
    }
    if (app.email && app.id) {
      const emailKey = app.email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
      await update(ref(db, `applicantRecords/${emailKey}/${app.id}`), patch);
    }

    setStatusBanner(`Updated ${app.refId} (${app.fullName}) to "${stageObj.label}".`);
  };

  const handleSendAdminReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedSessionId) return;
    const activeChat = chats.find((c) => c.sessionId === selectedSessionId);
    const agentName = activeChat?.agent?.name || "Elderlycare UK Advisor";

    await push(ref(db, `chats/${selectedSessionId}/messages`), {
      sender: "agent",
      agentName,
      text: replyText.trim(),
      timestamp: Date.now(),
    });

    await update(ref(db, `chats/${selectedSessionId}/meta`), {
      lastMessage: replyText.trim(),
      updatedAt: Date.now(),
      unreadAdmin: false,
    });

    setReplyText("");
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="bg-[#002664] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
            <ShieldCheck className="w-4 h-4 text-emerald-300" /> Elderlycare UK Operations Console
          </span>
          <h1 className="text-2xl font-bold mt-1">
            Application Review, Documents & 24/7 Live Chat Desk
          </h1>
          <p className="text-xs sm:text-sm text-sky-100 mt-1">
            Review applicant documents, resolve application issues, update status stages, and reply to visitors in real time.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("applications")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
              tab === "applications"
                ? "bg-white text-[#002664]"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            Applications ({applications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("chats")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
              tab === "chats"
                ? "bg-white text-[#002664]"
                : "bg-white/15 text-white hover:bg-white/25"
            }`}
          >
            <MessageSquare className="w-4 h-4" /> Live Chats ({chats.length})
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" /> {statusBanner}
        </div>
      )}

      {/* APPLICATIONS TAB */}
      {tab === "applications" && (
        <div className="space-y-4">
          {applications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-600">
              No candidate applications submitted yet.
            </div>
          ) : (
            applications.map((app) => (
              <ApplicationAdminCard
                key={app.id || app.refId}
                app={app}
                onSave={handleUpdateApplication}
              />
            ))
          )}
        </div>
      )}

      {/* LIVE CHATS TAB */}
      {tab === "chats" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Session List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 max-h-[560px] overflow-y-auto">
            <h2 className="font-bold text-sm text-[#002664] px-2 pb-2 border-b border-slate-100">
              Active Visitor & Applicant Chats
            </h2>
            {chats.length === 0 ? (
              <p className="text-xs text-slate-500 p-2">No live chat sessions yet.</p>
            ) : (
              chats.map((c) => (
                <button
                  key={c.sessionId}
                  type="button"
                  onClick={() => setSelectedSessionId(c.sessionId)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    selectedSessionId === c.sessionId
                      ? "bg-[#E8F1FA] border-[#005EB8]"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#002664] truncate">
                      {c.visitorName || "Visitor"}
                    </span>
                    {c.unreadAdmin && (
                      <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                        New
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    Agent: {c.agent?.name || "Pending Handoff"}
                  </p>
                  <p className="text-xs text-slate-700 truncate mt-1">
                    {c.lastMessage || "Started chat"}
                  </p>
                </button>
              ))
            )}
          </div>

          {/* Chat Thread & Reply Box */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 flex flex-col h-[560px] overflow-hidden">
            <div className="bg-[#F4F7FA] px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm text-[#002664]">
                  {chats.find((c) => c.sessionId === selectedSessionId)?.visitorName ||
                    "Select a chat session"}
                </p>
                <p className="text-[11px] text-slate-500">
                  Assigned Specialist:{" "}
                  {chats.find((c) => c.sessionId === selectedSessionId)?.agent?.name ||
                    "Elderlycare UK Support"}
                </p>
              </div>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#F4F7FA]">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[80%] flex flex-col ${
                    m.sender === "agent"
                      ? "ml-auto items-end"
                      : "mr-auto items-start"
                  }`}
                >
                  <span className="text-[10px] font-semibold text-slate-500 mb-0.5">
                    {m.sender === "agent"
                      ? `You (${m.agentName || "Agent"})`
                      : m.visitorName || "Visitor"}
                  </span>
                  <div
                    className={`px-3.5 py-2 rounded-2xl text-xs sm:text-sm ${
                      m.sender === "agent"
                        ? "bg-[#002664] text-white rounded-br-sm"
                        : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendAdminReply}
              className="p-3 bg-white border-t border-slate-200 flex gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply as the assigned Elderlycare UK specialist..."
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!selectedSessionId || !replyText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005EB8] hover:bg-[#002664] disabled:opacity-40 text-white text-sm font-semibold transition"
              >
                <Send className="w-4 h-4" /> Reply
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ApplicationAdminCard({ app, onSave }) {
  const [stage, setStage] = useState(app.statusStage || 1);
  const [note, setNote] = useState(app.adminNote || "");

  const docEntries = Object.entries(app.documents || {});

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <span className="text-xs font-bold text-[#005EB8]">{app.refId}</span>
          <h3 className="text-base sm:text-lg font-bold text-[#002664]">
            {app.fullName} — <span className="font-semibold">{app.jobTitle}</span>
          </h3>
          <p className="text-xs text-slate-600">
            Email: <strong>{app.email}</strong> • Phone: {app.phone || "N/A"} • Nationality:{" "}
            {app.nationality || "N/A"} • Employment: {app.currentEmployment || "N/A"}
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#E8F1FA] text-[#002664] text-xs font-bold self-start">
          CoS Needed: {app.cosRequired ? "Yes" : "No"} • Exp: {app.experienceYears}
        </span>
      </div>

      {/* Uploaded Documents */}
      <div>
        <p className="text-xs font-bold text-slate-700 mb-2">
          Uploaded Documents ({docEntries.length})
        </p>
        {docEntries.length === 0 ? (
          <p className="text-xs text-slate-500">No documents uploaded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {docEntries.map(([key, file]) => (
              <a
                key={key}
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FA] border border-slate-300 hover:border-[#005EB8] text-xs font-semibold text-[#002664]"
              >
                <FileText className="w-3.5 h-3.5 text-[#005EB8]" />
                <span className="capitalize">{key}:</span> {file.name || "Document"}
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Stage & Issue Resolution Note Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Update Status Stage
          </label>
          <select
            value={stage}
            onChange={(e) => setStage(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
          >
            {STAGE_OPTIONS.map((opt) => (
              <option key={opt.stage} value={opt.stage}>
                {opt.stage}. {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Admin Guidance / Issue Resolution Note (Visible in Applicant Portal)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Please re-upload a clearer passport scan, or CoS review underway..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
            />
            <button
              type="button"
              onClick={() => onSave(app, stage, note)}
              className="px-4 py-2 rounded-xl bg-[#002664] hover:bg-[#005EB8] text-white text-xs sm:text-sm font-semibold transition shrink-0"
            >
              Update Candidate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
