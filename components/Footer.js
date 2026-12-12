import Link from 'next/link';
import { MapPin, Phone, Mail, ShieldCheck, Award } from 'lucide-react';
'use client';
import { usePathname } from 'next/navigation';

// Inside your Footer component before return:
const pathname = usePathname();
if (pathname?.startsWith('/portal') || pathname?.startsWith('/admin')) {
  return null;
}


export default function Footer() {
  return (
    <footer id="official-footer" className="bg-slate-950 text-slate-200 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid md:grid-cols-3 gap-10">
        <div>
          <div className="flex items-center gap-3 mb-4">
            <img
              src="/Elderlycarevid/Elderlycareuklogo.png"
              alt="Elderlycare UK Logo"
              className="h-12 w-auto rounded-lg bg-white p-1"
            />
            <div>
              <p className="text-xl font-extrabold text-white">Elderlycare UK</p>
              <p className="text-sm text-blue-300">Established 1945 · Top 100 UK Care Homes</p>
            </div>
          </div>
          <p className="text-base text-slate-300 leading-relaxed">
            Dedicated to compassionate residential nursing, specialist dementia support, and ethical international healthcare recruitment.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-4">Official Address</h3>
          <div className="flex items-start gap-3 text-base text-slate-300 leading-relaxed">
            <MapPin className="w-5 h-5 text-blue-400 shrink-0 mt-1" />
            <address className="not-italic">
              <strong className="text-white block">Elderlycare UK</strong>
              25 High Street<br />
              Manchester<br />
              M1 1AA<br />
              United Kingdom
            </address>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold text-white mb-4">Quick Links & Governance</h3>
          <ul className="space-y-2.5 text-base">
            <li>
              <Link href="/jobs" className="text-slate-300 hover:text-white transition">
                Current Care & Nursing Vacancies
              </Link>
            </li>
            <li>
              <Link href="/apply" className="text-slate-300 hover:text-white transition">
                International Application Portal
              </Link>
            </li>
            <li>
              <Link href="/portal" className="text-slate-300 hover:text-white transition">
                Applicant Status & CoS Payment Portal
              </Link>
            </li>
            <li className="pt-2 flex items-center gap-2 text-sm text-emerald-400 font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>UK Visas & Immigration Licensed Sponsor</span>
            </li>
            <li className="flex items-center gap-2 text-sm text-amber-300 font-semibold">
              <Award className="w-4 h-4" />
              <span>Recognised Among UK&apos;s Top 100 Care Homes</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800 py-5 px-4 text-center text-sm text-slate-400">
        © {new Date().getFullYear()} Elderlycare UK · 25 High Street, Manchester, M1 1AA, United Kingdom. All rights reserved.
      </div>
    </footer>
  );
}
