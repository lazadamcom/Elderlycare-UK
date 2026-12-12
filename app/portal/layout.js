export const metadata = {
  title: 'Applicant Portal | Elderlycare UK',
  description: 'Dedicated Applicant Portal for Elderlycare UK international recruitment.',
};

export default function PortalLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-hidden">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-950 text-white text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0">
              ELDERLYCARE UK
            </span>
            <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">
              Applicant Portal
            </span>
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
            Recruitment Desk
          </span>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
