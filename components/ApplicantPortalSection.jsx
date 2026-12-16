'use client';

import { useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '@/lib/firebase';
import { Video, CalendarClock, CreditCard } from 'lucide-react';
import LiveInterviewRoom from '@/components/LiveInterviewRoom';

function getRoomKey({ applicantEmail, applicationId, applicantName }) {
  const raw = String(applicantEmail || applicationId || applicantName || 'applicant')
    .trim()
    .toLowerCase();
  return raw.replace(/[^a-z0-9]/g, '_');
}

export default function ApplicantPortalSection({ application = {}, onOpenCosPayment }) {
  const [roomData, setRoomData] = useState(null);
  const [callOpen, setCallOpen] = useState(false);

  const roomKey = getRoomKey({
    applicantEmail: application.email,
    applicationId: application.applicationId || application.id,
    applicantName: application.fullName,
  });

  useEffect(() => {
    const unsub = onValue(ref(db, `liveInterviews/${roomKey}`), (snap) => {
      setRoomData(snap.val() || null);
    });
    return () => unsub();
  }, [roomKey]);

  const interviewCompleted =
    Boolean(application.interviewCompleted) ||
    roomData?.status === 'ended' ||
    Boolean(roomData?.endedAt);

  const scheduledStartLabel =
    roomData?.scheduledStartLabel || application.interviewStartLabel || '';

  const movingNewsText = interviewCompleted
    ? 'CoS Payment Stage Open: Your interview is complete. Please complete your €120 CoS payment within the 48-hour payment window.'
    : scheduledStartLabel
      ? `Applicant Interview Notice: Your interview with Daniel Williams is scheduled to start at ${scheduledStartLabel}. Please ensure your camera and microphone are ready.`
      : 'Applicant Interview Notice: Your interview time will be communicated to you shortly via your registered email. Interviews take place within 24 hours after application.';

  return (
    <div className="space-y-4">
      {/* Top Moving News Ticker */}
      <div className="w-full bg-blue-950 text-white border-b border-blue-800 px-3 py-2 overflow-hidden">
        <marquee behavior="scroll" direction="left" scrollamount="5" className="text-xs sm:text-sm font-bold tracking-wide">
          {movingNewsText}
        </marquee>
      </div>

      {!interviewCompleted ? (
        <div className="bg-white rounded-2xl border-2 border-blue-200 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-black text-slate-950">Applicant interview</h2>
            <button
              type="button"
              onClick={() => setCallOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold transition"
            >
              <Video className="w-4 h-4" />
              <span>Interview</span>
            </button>
          </div>

          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
            Your interview time will be communicated to you shortly via your registered email. Your
            interview takes place within <strong>24 hours</strong> after application.
          </p>

          {scheduledStartLabel && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm font-extrabold text-blue-950">
              <CalendarClock className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Scheduled Interview Start Time: {scheduledStartLabel}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border-2 border-emerald-200 p-5 sm:p-6 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-black text-slate-950">
              Certificate of Sponsorship (CoS) Payment
            </h2>
            {typeof onOpenCosPayment === 'function' && (
              <button
                type="button"
                onClick={onOpenCosPayment}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-extrabold transition"
              >
                <CreditCard className="w-4 h-4" />
                <span>Proceed to CoS Payment</span>
              </button>
            )}
          </div>
          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
            Your interview has been completed. Please complete your <strong>€120</strong> CoS payment
            within <strong>48 hours</strong> before the payment window expires.
          </p>
        </div>
      )}

      {callOpen && (
        <LiveInterviewRoom
          applicantEmail={application.email}
          applicantName={application.fullName}
          role={application.role}
          applicationId={application.applicationId || application.id}
          onClose={() => setCallOpen(false)}
        />
      )}
    </div>
  );
}
