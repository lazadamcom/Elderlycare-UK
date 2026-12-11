'use client';

import { Megaphone } from 'lucide-react';

export default function NewsTicker() {
  const notices = [
    'IMPORTANT NOTICE: Follow all required procedures on the Elderlycare UK Payment Portal.',
    'APPLICANT REMINDER: Complete all applicable Certificate of Sponsorship (CoS) payment requirements promptly.',
    'DEADLINE ADVISORY: Observe your designated application window and submission deadlines to avoid delays.',
  ];

  return (
    <div className="bg-slate-900 text-white border-b border-blue-800/60 overflow-hidden">
      <div className="max-w-7xl mx-auto flex items-center">
        <div className="bg-blue-700 px-3.5 py-2.5 flex items-center gap-2 shrink-0 z-10 font-bold text-xs sm:text-sm uppercase tracking-wider">
          <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Official Notice</span>
        </div>
        <div className="relative flex-1 overflow-hidden py-2.5">
          <div className="animate-marquee whitespace-nowrap flex items-center gap-12 text-sm sm:text-base font-medium text-blue-50">
            {[...notices, ...notices].map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
