export const metadata = {
  title: 'International Recruitment Application | Elderlycare UK',
  description: 'Elderlycare UK International Recruitment Application',
};

export default function ApplyLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col overflow-x-hidden">
      <main className="flex-1">{children}</main>
    </div>
  );
}
