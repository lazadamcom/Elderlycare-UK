export const metadata = {
  title: 'Applicant Portal | Elderlycare UK',
  description: 'Elderlycare UK Applicant Portal',
};

export default function PortalLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-hidden">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
            Applicant Portal
          </h1>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
