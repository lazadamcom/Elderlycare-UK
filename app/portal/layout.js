export const metadata = {
  title: 'Applicant Portal | Elderlycare UK',
  description: 'Dedicated Applicant Portal for Elderlycare UK international recruitment.',
};

export default function PortalLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-950 text-white text-xs font-extrabold tracking-wide whitespace-nowrap shrink-0">
              ELDERLYCARE UK
            </span>
            <span className="text-sm sm:text-base font-bold text-slate-800 truncate">
              Applicant Portal
            </span>
          </div>
          <span className="text-xs sm:text-sm font-semibold text-slate-500 whitespace-nowrap shrink-0">
            Recruitment Desk
          </span>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="bg-white border-t border-slate-200 py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-slate-500">
          <span className="whitespace-nowrap">Elderlycare UK Applicant Portal</span>
          <span className="whitespace-nowrap">24/7 Live Support Available</span>
        </div>
      </footer>
    </div>
  );
}
