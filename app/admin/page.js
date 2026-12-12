'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ref, onValue, update } from 'firebase/database';
import { db } from '@/lib/firebase';
import { MessageSquare } from 'lucide-react';

export default function AdminPage() {
  const [applications, setApplications] = useState([]);
  const [selectedApp, setSelectedApp] = useState(null);
  const [statusNotice, setStatusNotice] = useState('');

  useEffect(() => {
    const appsRef = ref(db, 'applications');
    const unsub = onValue(appsRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.entries(val).map(([applicationId, item]) => ({
        applicationId,
        ...item,
      }));
      setApplications(list);
      setSelectedApp((prev) => {
        if (!prev && list.length > 0) return list[0];
        if (prev) {
          const updated = list.find((a) => a.applicationId === prev.applicationId);
          return updated || list[0] || null;
        }
        return null;
      });
    });
    return () => unsub();
  }, []);

  const handleMarkCosPaid = async (appItem) => {
    if (!appItem?.applicationId) return;
    setStatusNotice('');
    try {
      await update(ref(db, `applications/${appItem.applicationId}`), {
        cosFeeStatus: 'Paid (£120)',
        cosPaidAt: Date.now(),
      });
      setStatusNotice(`Marked CoS fee as Paid (£120) for ${appItem.fullName || appItem.email}.`);
    } catch {
      setStatusNotice('Unable to update CoS payment status.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-3">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-950">Admin</h1>
          <Link
            href="/admin/support"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold transition shrink-0 whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Live Support</span>
          </Link>
        </div>

        {statusNotice && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-950 font-semibold">
            {statusNotice}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-2 max-h-[420px] overflow-y-auto">
            <h2 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              Applicants ({applications.length})
            </h2>
            {applications.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No applications yet.</p>
            ) : (
              applications.map((app) => (
                <button
                  key={app.applicationId}
                  type="button"
                  onClick={() => setSelectedApp(app)}
                  className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between gap-2 ${
                    selectedApp?.applicationId === app.applicationId
                      ? 'bg-blue-50 border-blue-400'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {app.fullName || app.email}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{app.role || 'Applicant'}</p>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                    {app.cosFeeStatus || 'Pending'}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-base font-extrabold text-slate-950">Applicant Details</h2>
            {!selectedApp ? (
              <p className="text-xs sm:text-sm text-slate-500">Select an applicant.</p>
            ) : (
              <>
                <div className="text-xs sm:text-sm space-y-1.5 text-slate-700">
                  <p>
                    <strong>Name:</strong> {selectedApp.fullName || 'N/A'}
                  </p>
                  <p className="break-all">
                    <strong>Email:</strong> {selectedApp.email || 'N/A'}
                  </p>
                  <p>
                    <strong>Phone:</strong> {selectedApp.phone || 'N/A'}
                  </p>
                  <p>
                    <strong>Role:</strong> {selectedApp.role || 'N/A'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {selectedApp.passportUrl && (
                    <a
                      href={selectedApp.passportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap"
                    >
                      Passport
                    </a>
                  )}
                  {selectedApp.cvUrl && (
                    <a
                      href={selectedApp.cvUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 whitespace-nowrap"
                    >
                      CV
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleMarkCosPaid(selectedApp)}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold whitespace-nowrap"
                  >
                    Mark Paid
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
