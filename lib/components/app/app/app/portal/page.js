"use client";

import { useState, useEffect } from "react";
import { auth, db, uploadDocumentToCloudinary } from "@/lib/firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { ref, onValue, update } from "firebase/database";
import {
  UserCheck,
  LogOut,
  FileText,
  Upload,
  CheckCircle2,
  Loader2,
  Briefcase,
  Search,
} from "lucide-react";

const STAGES = [
  "Application Received",
  "Document Verification",
  "Care / Clinical Matching",
  "Interview Scheduled",
  "CoS & Offer Issued",
];

const DOC_SLOTS = [
  { key: "passport", label: "International Passport" },
  { key: "cv", label: "Updated CV" },
  { key: "police", label: "Police Clearance / DBS" },
  { key: "qualification", label: "Qualification / Certificate" },
];

export default function ApplicantPortalPage() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [lookupEmail, setLookupEmail] = useState("");
  const [records, setRecords] = useState([]);
  const [savingId, setSavingId] = useState("");
  const [uploadingKey, setUploadingKey] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser?.email) {
        setLookupEmail(currentUser.email);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const activeEmail = (user?.email || lookupEmail).trim().toLowerCase();
    if (!activeEmail) {
      setRecords([]);
      return;
    }

    const emailKey = activeEmail.replace(/[^a-z0-9]/g, "_");
    const recRef = ref(db, `applicantRecords/${emailKey}`);
    const unsub = onValue(recRef, (snap) => {
      const val = snap.val();
      if (!val) {
        setRecords([]);
        return;
      }
      const list = Object.entries(val).map(([key, item]) => ({
        ...item,
        recordKey: key,
      }));
      list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      setRecords(list);
    });

    return () => unsub();
  }, [user, lookupEmail]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);
    try {
      if (mode === "register") {
        await createUserWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
      } else {
        await signInWithEmailAndPassword(auth, emailInput.trim(), passwordInput);
      }
      setLookupEmail(emailInput.trim());
    } catch (err) {
      setAuthError(err.message || "Authentication failed. Please check your details.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFieldChange = (recordKey, field, value) => {
    setRecords((prev) =>
      prev.map((r) => (r.recordKey === recordKey ? { ...r, [field]: value } : r))
    );
  };

  const handleSavePersonalUpdate = async (rec) => {
    setFeedback("");
    setSavingId(rec.recordKey);
    try {
      const activeEmail = (user?.email || lookupEmail).trim().toLowerCase();
      const emailKey = activeEmail.replace(/[^a-z0-9]/g, "_");
      const updates = {
        fullName: rec.fullName || "",
        phone: rec.phone || "",
        nationality: rec.nationality || "",
        currentEmployment: rec.currentEmployment || "",
        nmcOrPin: rec.nmcOrPin || "",
        updatedAt: Date.now(),
      };

      await update(ref(db, `applicantRecords/${emailKey}/${rec.recordKey}`), updates);
      if (rec.id) {
        await update(ref(db, `applications/${rec.id}`), updates);
      }
      setFeedback(`Saved personal & employment updates for ${rec.refId}.`);
    } catch (err) {
      setFeedback("Could not save updates. Please try again.");
    } finally {
      setSavingId("");
    }
  };

  const handlePortalDocUpload = async (rec, slotKey, file) => {
    if (!file) return;
    setFeedback("");
    const busyId = `${rec.recordKey}_${slotKey}`;
    setUploadingKey(busyId);
    try {
      const uploaded = await uploadDocumentToCloudinary(file);
      const activeEmail = (user?.email || lookupEmail).trim().toLowerCase();
      const emailKey = activeEmail.replace(/[^a-z0-9]/g, "_");
      const nextDocs = { ...(rec.documents || {}), [slotKey]: uploaded };

      await update(ref(db, `applicantRecords/${emailKey}/${rec.recordKey}`), {
        documents: nextDocs,
        updatedAt: Date.now(),
      });
      if (rec.id) {
        await update(ref(db, `applications/${rec.id}`), {
          documents: nextDocs,
          updatedAt: Date.now(),
        });
      }
      setFeedback(`Uploaded ${uploaded.name} for ${rec.refId}.`);
    } catch (err) {
      setFeedback(err.message || "Document upload failed.");
    } finally {
      setUploadingKey("");
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Banner */}
      <div className="bg-[#002664] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
            <UserCheck className="w-4 h-4 text-emerald-300" /> Elderlycare UK Candidate Portal
          </span>
          <h1 className="text-2xl font-bold mt-1">
            Personal Data, Employment Updates & Application Status
          </h1>
          <p className="text-xs sm:text-sm text-sky-100 mt-1">
            Manage your personal profile, employment status, uploaded documents, and CoS/application progress in one place.
          </p>
        </div>

        {authReady && user && (
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition shrink-0 self-start sm:self-center"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        )}
      </div>

      {/* Account Login / Create Account + Email Lookup */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex gap-2 mb-4">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
                mode === "login"
                  ? "bg-[#002664] text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              Applicant Login
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold ${
                mode === "register"
                  ? "bg-[#002664] text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              Create Account
            </button>
          </div>

          {user ? (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900">
              Signed in as <strong>{user.email}</strong>. Your personal records linked to this email are shown below.
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                  {authError}
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[#002664] hover:bg-[#005EB8] text-white font-semibold text-sm py-2.5 rounded-xl transition"
              >
                {authLoading
                  ? "Please wait..."
                  : mode === "register"
                  ? "Create Applicant Account"
                  : "Login to Portal"}
              </button>
            </form>
          )}
        </div>

        {/* Direct Email Tracker (even before creating a password) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="font-bold text-[#002664] text-base flex items-center gap-2">
              <Search className="w-4 h-4 text-[#005EB8]" /> Track Application by Email
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Entered an email during application submission? View your status and update your personal or employment details right away.
            </p>
            <div className="mt-3">
              <input
                type="email"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                placeholder="Enter your application email..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            This portal is dedicated strictly to your personal data, employment status, uploaded documents, and application progress.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#E8F1FA] border border-blue-200 text-xs sm:text-sm font-semibold text-[#002664] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#005EB8]" /> {feedback}
        </div>
      )}

      {/* Records List */}
      {records.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="font-bold text-[#002664]">No applications loaded for this email yet</p>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Apply for any UK role on the home page using your email address, or sign in with your registered applicant account.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {records.map((rec) => {
            const currentStageIndex = Math.max(
              0,
              Math.min(STAGES.length - 1, (rec.statusStage || 1) - 1)
            );

            return (
              <div
                key={rec.recordKey}
                className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-xs font-bold text-[#005EB8]">
                      Ref: {rec.refId}
                    </span>
                    <h3 className="text-lg font-bold text-[#002664]">{rec.jobTitle}</h3>
                    <p className="text-xs text-slate-600">
                      {rec.location} • {rec.employer} • {rec.salary}
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-[#E8F1FA] text-[#002664] text-xs font-bold self-start">
                    {rec.statusLabel || STAGES[currentStageIndex]}
                  </span>
                </div>

                {/* Stage Bar */}
                <div>
                  <p className="text-xs font-bold text-slate-700 mb-2">
                    Application Progress
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {STAGES.map((stageName, idx) => {
                      const reached = idx <= currentStageIndex;
                      return (
                        <div
                          key={stageName}
                          className={`p-2 rounded-lg border text-[11px] font-semibold ${
                            reached
                              ? "bg-[#002664] text-white border-[#002664]"
                              : "bg-slate-50 text-slate-400 border-slate-200"
                          }`}
                        >
                          {idx + 1}. {stageName}
                        </div>
                      );
                    })}
                  </div>
                  {rec.adminNote && (
                    <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <strong>Admin / Specialist Note:</strong> {rec.adminNote}
                    </div>
                  )}
                </div>

                {/* Editable Personal Data & Employment Status */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={rec.fullName || ""}
                      onChange={(e) =>
                        handleFieldChange(rec.recordKey, "fullName", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone / WhatsApp
                    </label>
                    <input
                      type="text"
                      value={rec.phone || ""}
                      onChange={(e) =>
                        handleFieldChange(rec.recordKey, "phone", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employment Status
                    </label>
                    <select
                      value={rec.currentEmployment || "Employed"}
                      onChange={(e) =>
                        handleFieldChange(
                          rec.recordKey,
                          "currentEmployment",
                          e.target.value
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
                    >
                      <option value="Employed">Currently Employed</option>
                      <option value="Unemployed">Currently Unemployed</option>
                      <option value="Self-Employed / Contract">Contract / Care Agency</option>
                      <option value="Recent Graduate">Recent Graduate</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleSavePersonalUpdate(rec)}
                    disabled={savingId === rec.recordKey}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#005EB8] hover:bg-[#002664] text-white text-xs sm:text-sm font-semibold transition"
                  >
                    {savingId === rec.recordKey ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                      </>
                    ) : (
                      "Save Personal & Employment Updates"
                    )}
                  </button>
                </div>

                {/* Documents Section */}
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-700 mb-2.5">
                    Application Documents
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {DOC_SLOTS.map((slot) => {
                      const doc = rec.documents?.[slot.key];
                      const busy = uploadingKey === `${rec.recordKey}_${slot.key}`;
                      return (
                        <div
                          key={slot.key}
                          className="p-3 rounded-xl bg-[#F4F7FA] border border-slate-200 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">
                              {slot.label}
                            </p>
                            {doc?.url ? (
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-[#005EB8] font-semibold hover:underline"
                              >
                                <FileText className="w-3.5 h-3.5" /> View Uploaded File
                              </a>
                            ) : (
                              <span className="text-[11px] text-slate-500">Not uploaded</span>
                            )}
                          </div>
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#002664] shrink-0">
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>{doc?.url ? "Update" : "Upload"}</span>
                            <input
                              type="file"
                              className="hidden"
                              disabled={busy}
                              onChange={(e) =>
                                handlePortalDocUpload(rec, slot.key, e.target.files?.[0])
                              }
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
