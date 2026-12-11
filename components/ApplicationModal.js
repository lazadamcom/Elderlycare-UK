"use client";

import { useState } from "react";
import {
  X,
  CheckCircle2,
  Upload,
  FileText,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Loader2,
} from "lucide-react";
import { db, uploadDocumentToCloudinary } from "@/lib/firebase";
import { ref, push, set } from "firebase/database";

const REQUIRED_DOCS = [
  { key: "passport", label: "International Passport (Bio Page)" },
  { key: "cv", label: "Updated Healthcare / Care CV" },
  { key: "police", label: "Police Clearance / DBS Certificate" },
  { key: "qualification", label: "Nursing / Care Certificate or Degree" },
];

export default function ApplicationModal({ job, onClose }) {
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState("");
  const [submittedRef, setSubmittedRef] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Step 1: Automated Eligibility & CoS Check
  const [needsCos, setNeedsCos] = useState("yes");
  const [experienceYears, setExperienceYears] = useState("1-2 years");
  const [englishStatus, setEnglishStatus] = useState("Fluent / IELTS or OET");

  // Step 2: Personal & Employment Profile
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [nationality, setNationality] = useState("");
  const [currentEmployment, setCurrentEmployment] = useState("Employed");
  const [nmcOrPin, setNmcOrPin] = useState("");

  // Step 3: Uploaded Documents (Cloudinary URLs)
  const [docs, setDocs] = useState({});

  if (!job) return null;

  const handleFileChange = async (docKey, file) => {
    if (!file) return;
    setErrorMsg("");
    setUploadingKey(docKey);
    try {
      const uploaded = await uploadDocumentToCloudinary(file);
      setDocs((prev) => ({ ...prev, [docKey]: uploaded }));
    } catch (err) {
      setErrorMsg(err.message || "Could not upload document. Check Cloudinary settings.");
    } finally {
      setUploadingKey("");
    }
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!fullName.trim() || !email.trim()) {
      setErrorMsg("Please enter your full name and email address.");
      return;
    }

    setSubmitting(true);
    try {
      const refId = `ECUK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const emailKey = email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");

      const applicationPayload = {
        refId,
        jobId: job.id,
        jobTitle: job.title,
        location: job.locationLabel,
        employer: job.employer,
        salary: job.salary,
        cosRequired: needsCos === "yes",
        experienceYears,
        englishStatus,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        nationality: nationality.trim(),
        currentEmployment,
        nmcOrPin: nmcOrPin.trim(),
        documents: docs,
        statusStage: 1, // 1: Received, 2: Doc Review, 3: Employer Match, 4: Interview, 5: CoS & Offer
        statusLabel: "Application Received — Automated Screening",
        adminNote: "Your application and uploaded documents are queued for review.",
        submittedAt: Date.now(),
      };

      // Save to global applications list for Admin Desk
      const newAppRef = push(ref(db, "applications"));
      await set(newAppRef, { ...applicationPayload, id: newAppRef.key });

      // Save under applicant email key for Applicant Portal lookup
      await set(ref(db, `applicantRecords/${emailKey}/${newAppRef.key}`), {
        ...applicationPayload,
        id: newAppRef.key,
      });

      // Trigger automated Resend emails (non-blocking)
      fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "NEW_APPLICATION",
          applicantName: fullName.trim(),
          applicantEmail: email.trim().toLowerCase(),
          jobTitle: job.title,
          location: job.locationLabel,
          refId,
        }),
      }).catch(() => {});

      setSubmittedRef(refId);
      setStep(4);
    } catch (err) {
      setErrorMsg(err.message || "Submission failed. Please check your connection.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#002664] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider bg-[#005EB8] px-2.5 py-0.5 rounded-full mb-1">
              {job.cosAvailable ? "Certificate of Sponsorship (CoS) Available" : "UK Role"}
            </span>
            <h3 className="text-base sm:text-lg font-bold leading-snug">{job.title}</h3>
            <p className="text-xs text-sky-200">
              {job.locationLabel} • {job.employer} • {job.salary}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white shrink-0"
            aria-label="Close application modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="bg-[#F4F7FA] px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs font-semibold">
          {["1. CoS & Fit", "2. Personal Data", "3. Documents", "4. Confirmation"].map(
            (label, idx) => {
              const sNum = idx + 1;
              const active = step === sNum;
              const done = step > sNum;
              return (
                <span
                  key={label}
                  className={`px-2.5 py-1 rounded-full ${
                    active
                      ? "bg-[#002664] text-white"
                      : done
                      ? "bg-emerald-100 text-emerald-800"
                      : "text-slate-500"
                  }`}
                >
                  {label}
                </span>
              );
            }
          )}
        </div>

        <div className="p-5 sm:p-6 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="bg-[#E8F1FA] border border-blue-200 rounded-xl p-3.5 text-xs sm:text-sm text-[#002664] flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#005EB8] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Automated Eligibility & Sponsorship Check</p>
                  <p className="text-slate-700 mt-0.5">
                    Elderlycare UK provides structured recruitment and Certificate of Sponsorship (CoS) guidance for eligible UK Health & Care candidates.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Do you require UK Visa Sponsorship (Certificate of Sponsorship / CoS)?
                </label>
                <select
                  value={needsCos}
                  onChange={(e) => setNeedsCos(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#005EB8] focus:outline-none"
                >
                  <option value="yes">Yes — I require Certificate of Sponsorship (CoS)</option>
                  <option value="no">No — I already hold valid UK right to work</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  Relevant Care / Nursing / Medical Experience
                </label>
                <select
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#005EB8] focus:outline-none"
                >
                  <option value="Under 1 year / Trainee">Under 1 year / Entry Level</option>
                  <option value="1-2 years">1 – 2 years experience</option>
                  <option value="3-5 years">3 – 5 years experience</option>
                  <option value="5+ years">5+ years senior experience</option>
                </select>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                  English Language Readiness
                </label>
                <select
                  value={englishStatus}
                  onChange={(e) => setEnglishStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#005EB8] focus:outline-none"
                >
                  <option value="Fluent / IELTS or OET">Fluent / IELTS or OET Completed or Planned</option>
                  <option value="Degree Taught in English">Medical/Care Degree Taught in English</option>
                  <option value="Intermediate / Preparing">Intermediate / Preparing for Assessment</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-2 bg-[#002664] hover:bg-[#005EB8] text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition"
                >
                  Continue to Personal Data <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name (as on Passport) *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Chidinma Okafor"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address (for Portal & Updates) *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone / WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+44 / +234 / +63..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nationality / Country of Residence
                  </label>
                  <input
                    type="text"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    placeholder="e.g. Nigeria, Philippines, India"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Current Employment Status
                  </label>
                  <select
                    value={currentEmployment}
                    onChange={(e) => setCurrentEmployment(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-[#005EB8] focus:outline-none"
                  >
                    <option value="Employed">Currently Employed</option>
                    <option value="Unemployed">Currently Unemployed / Seeking Role</option>
                    <option value="Self-Employed / Contract">Contract / Care Agency</option>
                    <option value="Recent Graduate">Recent Health / Care Graduate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NMC PIN / Registration ID (if applicable)
                  </label>
                  <input
                    type="text"
                    value={nmcOrPin}
                    onChange={(e) => setNmcOrPin(e.target.value)}
                    placeholder="Optional or 'Pending'"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#005EB8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-semibold text-sm px-3 py-2"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!fullName.trim() || !email.trim()) {
                      setErrorMsg("Please fill in your Full Name and Email Address.");
                      return;
                    }
                    setErrorMsg("");
                    setStep(3);
                  }}
                  className="inline-flex items-center gap-2 bg-[#002664] hover:bg-[#005EB8] text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition"
                >
                  Continue to Documents <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <form onSubmit={handleSubmitApplication} className="space-y-3.5">
              <p className="text-xs sm:text-sm text-slate-600">
                Upload clear scans or PDFs below. Every file is stored securely and sent straight to the <strong>Admin Review Desk</strong> so our team can verify or assist if anything needs attention.
              </p>

              <div className="space-y-2.5">
                {REQUIRED_DOCS.map((item) => {
                  const uploaded = docs[item.key];
                  const isUploading = uploadingKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-[#F4F7FA]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                          {item.label}
                        </p>
                        {uploaded ? (
                          <a
                            href={uploaded.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" /> {uploaded.name} (Uploaded)
                          </a>
                        ) : (
                          <p className="text-[11px] text-slate-500">PDF, JPG, or PNG</p>
                        )}
                      </div>

                      <label className="shrink-0 cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#005EB8] text-xs font-semibold text-[#002664] transition">
                        {isUploading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading...
                          </>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" /> {uploaded ? "Replace" : "Upload"}
                          </>
                        )}
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          className="hidden"
                          disabled={isUploading}
                          onChange={(e) => handleFileChange(item.key, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-semibold text-sm px-3 py-2"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingKey !== ""}
                  className="inline-flex items-center gap-2 bg-[#005EB8] hover:bg-[#002664] disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition shadow"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      Submit Application <CheckCircle2 className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 4: CONFIRMATION */}
          {step === 4 && (
            <div className="text-center py-4 space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h4 className="text-lg font-bold text-[#002664]">
                  Application Submitted Successfully
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Your application for <strong>{job.title}</strong> ({job.locationLabel}) has been logged for automated screening and admin document review.
                </p>
              </div>
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 inline-block text-left">
                <p className="text-xs text-slate-500">Reference Tracking ID</p>
                <p className="text-base font-bold text-[#002664]">{submittedRef}</p>
                <p className="text-xs text-slate-500 mt-2">Applicant Portal Email</p>
                <p className="text-xs font-semibold text-slate-800">{email}</p>
              </div>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <a
                  href="/portal"
                  className="px-4 py-2.5 rounded-xl bg-[#002664] text-white text-xs sm:text-sm font-semibold hover:bg-[#005EB8] transition"
                >
                  Open Applicant Portal
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 transition"
                >
                  Browse More Roles
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
   }
