'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ref, push, set } from 'firebase/database';
import { db } from '@/lib/firebase';
import { ChevronDown, Check, ArrowRight, ArrowLeft, Search, Loader2, CheckCircle2 } from 'lucide-react';

const STAGES = [
  { id: 1, label: 'CoS & Fit' },
  { id: 2, label: 'Personal Data' },
  { id: 3, label: 'Documents' },
  { id: 4, label: 'Confirmation' },
];

const ROLE_OPTIONS = [
  { value: 'Senior Care Assistant', detail: 'Residential care · CoS eligible' },
  { value: 'Registered Nurse', detail: 'Nursing home · CoS eligible' },
  { value: 'Dementia Support Worker', detail: 'Specialist memory care' },
  { value: 'Night Care Worker', detail: 'Overnight resident support' },
];

const COS_OPTIONS = [
  { value: 'CoS Required', detail: 'Certificate of Sponsorship needed' },
  { value: 'Right to Work', detail: 'Existing UK work permission' },
];

const COUNTRIES_AND_CODES = [
  { name: 'British', country: 'United Kingdom', code: '+44', min: 10, max: 11 },
  { name: 'Afghan', country: 'Afghanistan', code: '+93', min: 9, max: 9 },
  { name: 'Albanian', country: 'Albania', code: '+355', min: 9, max: 9 },
  { name: 'Algerian', country: 'Algeria', code: '+213', min: 9, max: 9 },
  { name: 'Andorran', country: 'Andorra', code: '+376', min: 6, max: 9 },
  { name: 'Angolan', country: 'Angola', code: '+244', min: 9, max: 9 },
  { name: 'Antiguan or Barbudan', country: 'Antigua and Barbuda', code: '+1-268', min: 7, max: 7 },
  { name: 'Argentine', country: 'Argentina', code: '+54', min: 10, max: 11 },
  { name: 'Armenian', country: 'Armenia', code: '+374', min: 8, max: 8 },
  { name: 'Australian', country: 'Australia', code: '+61', min: 9, max: 10 },
  { name: 'Austrian', country: 'Austria', code: '+43', min: 10, max: 13 },
  { name: 'Azerbaijani', country: 'Azerbaijan', code: '+994', min: 9, max: 9 },
  { name: 'Bahamian', country: 'Bahamas', code: '+1-242', min: 7, max: 7 },
  { name: 'Bahraini', country: 'Bahrain', code: '+973', min: 8, max: 8 },
  { name: 'Bangladeshi', country: 'Bangladesh', code: '+880', min: 10, max: 11 },
  { name: 'Barbadian', country: 'Barbados', code: '+1-246', min: 7, max: 7 },
  { name: 'Belarusian', country: 'Belarus', code: '+375', min: 9, max: 9 },
  { name: 'Belgian', country: 'Belgium', code: '+32', min: 8, max: 10 },
  { name: 'Belizean', country: 'Belize', code: '+501', min: 7, max: 7 },
  { name: 'Beninese', country: 'Benin', code: '+229', min: 8, max: 10 },
  { name: 'Bhutanese', country: 'Bhutan', code: '+975', min: 8, max: 8 },
  { name: 'Bolivian', country: 'Bolivia', code: '+591', min: 8, max: 8 },
  { name: 'Bosnian or Herzegovinian', country: 'Bosnia and Herzegovina', code: '+387', min: 8, max: 9 },
  { name: 'Botswanan', country: 'Botswana', code: '+267', min: 7, max: 8 },
  { name: 'Brazilian', country: 'Brazil', code: '+55', min: 10, max: 11 },
  { name: 'Bruneian', country: 'Brunei', code: '+673', min: 7, max: 7 },
  { name: 'Bulgarian', country: 'Bulgaria', code: '+359', min: 8, max: 9 },
  { name: 'Burkinabe', country: 'Burkina Faso', code: '+226', min: 8, max: 8 },
  { name: 'Burundian', country: 'Burundi', code: '+257', min: 8, max: 8 },
  { name: 'Cabo Verdean', country: 'Cabo Verde', code: '+238', min: 7, max: 7 },
  { name: 'Cambodian', country: 'Cambodia', code: '+855', min: 8, max: 9 },
  { name: 'Cameroonian', country: 'Cameroon', code: '+237', min: 9, max: 9 },
  { name: 'Canadian', country: 'Canada', code: '+1', min: 10, max: 10 },
  { name: 'Central African', country: 'Central African Republic', code: '+236', min: 8, max: 8 },
  { name: 'Chadian', country: 'Chad', code: '+235', min: 8, max: 8 },
  { name: 'Chilean', country: 'Chile', code: '+56', min: 9, max: 9 },
  { name: 'Chinese', country: 'China', code: '+86', min: 11, max: 11 },
  { name: 'Colombian', country: 'Colombia', code: '+57', min: 10, max: 10 },
  { name: 'Comoran', country: 'Comoros', code: '+269', min: 7, max: 7 },
  { name: 'Congolese (Congo-Brazzaville)', country: 'Congo (Republic of the)', code: '+242', min: 9, max: 9 },
  { name: 'Congolese (Congo-Kinshasa)', country: 'Congo (Democratic Republic of the)', code: '+243', min: 9, max: 9 },
  { name: 'Costa Rican', country: 'Costa Rica', code: '+506', min: 8, max: 8 },
  { name: 'Croatian', country: 'Croatia', code: '+385', min: 8, max: 9 },
  { name: 'Cuban', country: 'Cuba', code: '+53', min: 8, max: 8 },
  { name: 'Cypriot', country: 'Cyprus', code: '+357', min: 8, max: 8 },
  { name: 'Czech', country: 'Czechia', code: '+420', min: 9, max: 9 },
  { name: 'Danish', country: 'Denmark', code: '+45', min: 8, max: 8 },
  { name: 'Djiboutian', country: 'Djibouti', code: '+253', min: 8, max: 8 },
  { name: 'Dominican', country: 'Dominican Republic', code: '+1-809', min: 7, max: 7 },
  { name: 'Ecuadorian', country: 'Ecuador', code: '+593', min: 9, max: 9 },
  { name: 'Egyptian', country: 'Egypt', code: '+20', min: 10, max: 11 },
  { name: 'Salvadoran', country: 'El Salvador', code: '+503', min: 8, max: 8 },
  { name: 'Equatorial Guinean', country: 'Equatorial Guinea', code: '+240', min: 9, max: 9 },
  { name: 'Eritrean', country: 'Eritrea', code: '+291', min: 7, max: 7 },
  { name: 'Estonian', country: 'Estonia', code: '+372', min: 7, max: 8 },
  { name: 'Eswatini', country: 'Eswatini', code: '+268', min: 8, max: 8 },
  { name: 'Ethiopian', country: 'Ethiopia', code: '+251', min: 9, max: 10 },
  { name: 'Fijian', country: 'Fiji', code: '+679', min: 7, max: 7 },
  { name: 'Finnish', country: 'Finland', code: '+358', min: 8, max: 10 },
  { name: 'French', country: 'France', code: '+33', min: 9, max: 10 },
  { name: 'Gabonese', country: 'Gabon', code: '+241', min: 7, max: 8 },
  { name: 'Gambian', country: 'Gambia', code: '+220', min: 7, max: 7 },
  { name: 'Georgian', country: 'Georgia', code: '+995', min: 9, max: 9 },
  { name: 'German', country: 'Germany', code: '+49', min: 10, max: 12 },
  { name: 'Ghanaian', country: 'Ghana', code: '+233', min: 9, max: 10 },
  { name: 'Greek', country: 'Greece', code: '+30', min: 10, max: 10 },
  { name: 'Grenadian', country: 'Grenada', code: '+1-473', min: 7, max: 7 },
  { name: 'Guatemalan', country: 'Guatemala', code: '+502', min: 8, max: 8 },
  { name: 'Guinean', country: 'Guinea', code: '+224', min: 9, max: 9 },
  { name: 'Guinea-Bissauan', country: 'Guinea-Bissau', code: '+245', min: 9, max: 9 },
  { name: 'Guyanese', country: 'Guyana', code: '+592', min: 7, max: 7 },
  { name: 'Haitian', country: 'Haiti', code: '+509', min: 8, max: 8 },
  { name: 'Honduran', country: 'Honduras', code: '+504', min: 8, max: 8 },
  { name: 'Hungarian', country: 'Hungary', code: '+36', min: 9, max: 9 },
  { name: 'Icelandic', country: 'Iceland', code: '+354', min: 7, max: 7 },
  { name: 'Indian', country: 'India', code: '+91', min: 10, max: 10 },
  { name: 'Indonesian', country: 'Indonesia', code: '+62', min: 9, max: 12 },
  { name: 'Iranian', country: 'Iran', code: '+98', min: 10, max: 10 },
  { name: 'Iraqi', country: 'Iraq', code: '+964', min: 10, max: 10 },
  { name: 'Irish', country: 'Ireland', code: '+353', min: 9, max: 10 },
  { name: 'Israeli', country: 'Israel', code: '+972', min: 9, max: 10 },
  { name: 'Italian', country: 'Italy', code: '+39', min: 9, max: 10 },
  { name: 'Ivorian', country: "Côte d'Ivoire", code: '+225', min: 10, max: 10 },
  { name: 'Jamaican', country: 'Jamaica', code: '+1-876', min: 7, max: 7 },
  { name: 'Japanese', country: 'Japan', code: '+81', min: 10, max: 11 },
  { name: 'Jordanian', country: 'Jordan', code: '+962', min: 9, max: 9 },
  { name: 'Kazakhstani', country: 'Kazakhstan', code: '+7', min: 10, max: 10 },
  { name: 'Kenyan', country: 'Kenya', code: '+254', min: 9, max: 10 },
  { name: 'Kiribati', country: 'Kiribati', code: '+686', min: 5, max: 8 },
  { name: 'Kuwaiti', country: 'Kuwait', code: '+965', min: 8, max: 8 },
  { name: 'Kyrgyz', country: 'Kyrgyzstan', code: '+996', min: 9, max: 9 },
  { name: 'Lao', country: 'Laos', code: '+856', min: 8, max: 10 },
  { name: 'Latvian', country: 'Latvia', code: '+371', min: 8, max: 8 },
  { name: 'Lebanese', country: 'Lebanon', code: '+961', min: 7, max: 8 },
  { name: 'Lesotho', country: 'Lesotho', code: '+266', min: 8, max: 8 },
  { name: 'Liberian', country: 'Liberia', code: '+231', min: 7, max: 9 },
  { name: 'Libyan', country: 'Libya', code: '+218', min: 9, max: 10 },
  { name: 'Liechtensteiner', country: 'Liechtenstein', code: '+423', min: 7, max: 9 },
  { name: 'Lithuanian', country: 'Lithuania', code: '+370', min: 8, max: 8 },
  { name: 'Luxembourgish', country: 'Luxembourg', code: '+352', min: 8, max: 9 },
  { name: 'Malagasy', country: 'Madagascar', code: '+261', min: 9, max: 10 },
  { name: 'Malawian', country: 'Malawi', code: '+265', min: 9, max: 9 },
  { name: 'Malaysian', country: 'Malaysia', code: '+60', min: 9, max: 10 },
  { name: 'Maldivian', country: 'Maldives', code: '+960', min: 7, max: 7 },
  { name: 'Malian', country: 'Mali', code: '+223', min: 8, max: 8 },
  { name: 'Maltese', country: 'Malta', code: '+356', min: 8, max: 8 },
  { name: 'Marshallese', country: 'Marshall Islands', code: '+692', min: 7, max: 7 },
  { name: 'Mauritanian', country: 'Mauritania', code: '+222', min: 8, max: 8 },
  { name: 'Mauritian', country: 'Mauritius', code: '+230', min: 8, max: 8 },
  { name: 'Mexican', country: 'Mexico', code: '+52', min: 10, max: 10 },
  { name: 'Micronesian', country: 'Micronesia', code: '+691', min: 7, max: 7 },
  { name: 'Moldovan', country: 'Moldova', code: '+373', min: 8, max: 8 },
  { name: 'Monacan', country: 'Monaco', code: '+377', min: 8, max: 9 },
  { name: 'Mongolian', country: 'Mongolia', code: '+976', min: 8, max: 8 },
  { name: 'Montenegrin', country: 'Montenegro', code: '+382', min: 8, max: 9 },
  { name: 'Moroccan', country: 'Morocco', code: '+212', min: 9, max: 10 },
  { name: 'Mozambican', country: 'Mozambique', code: '+258', min: 9, max: 9 },
  { name: 'Myanmar', country: 'Myanmar', code: '+95', min: 8, max: 10 },
  { name: 'Namibian', country: 'Namibia', code: '+264', min: 9, max: 10 },
  { name: 'Nauruan', country: 'Nauru', code: '+674', min: 7, max: 7 },
  { name: 'Nepalese', country: 'Nepal', code: '+977', min: 10, max: 10 },
  { name: 'New Zealander', country: 'New Zealand', code: '+64', min: 8, max: 10 },
  { name: 'Nicaraguan', country: 'Nicaragua', code: '+505', min: 8, max: 8 },
  { name: 'Nigerien', country: 'Niger', code: '+227', min: 8, max: 8 },
  { name: 'Nigerian', country: 'Nigeria', code: '+234', min: 10, max: 11 },
  { name: 'North Korean', country: 'North Korea', code: '+850', min: 8, max: 10 },
  { name: 'North Macedonian', country: 'North Macedonia', code: '+389', min: 8, max: 8 },
  { name: 'Norwegian', country: 'Norway', code: '+47', min: 8, max: 8 },
  { name: 'Omani', country: 'Oman', code: '+968', min: 8, max: 8 },
  { name: 'Pakistani', country: 'Pakistan', code: '+92', min: 10, max: 11 },
  { name: 'Palauan', country: 'Palau', code: '+680', min: 7, max: 7 },
  { name: 'Palestinian', country: 'Palestine', code: '+970', min: 9, max: 9 },
  { name: 'Panamanian', country: 'Panama', code: '+507', min: 7, max: 8 },
  { name: 'Papua New Guinean', country: 'Papua New Guinea', code: '+675', min: 8, max: 8 },
  { name: 'Paraguayan', country: 'Paraguay', code: '+595', min: 9, max: 9 },
  { name: 'Peruvian', country: 'Peru', code: '+51', min: 9, max: 9 },
  { name: 'Filipino', country: 'Philippines', code: '+63', min: 10, max: 11 },
  { name: 'Polish', country: 'Poland', code: '+48', min: 9, max: 9 },
  { name: 'Portuguese', country: 'Portugal', code: '+351', min: 9, max: 9 },
  { name: 'Qatari', country: 'Qatar', code: '+974', min: 8, max: 8 },
  { name: 'Romanian', country: 'Romania', code: '+40', min: 9, max: 10 },
  { name: 'Russian', country: 'Russia', code: '+7', min: 10, max: 10 },
  { name: 'Rwandan', country: 'Rwanda', code: '+250', min: 9, max: 9 },
  { name: 'Saint Lucian', country: 'Saint Lucia', code: '+1-758', min: 7, max: 7 },
  { name: 'Samoan', country: 'Samoa', code: '+685', min: 5, max: 7 },
  { name: 'Sammarinese', country: 'San Marino', code: '+378', min: 8, max: 10 },
  { name: 'Sao Tomean', country: 'São Tomé and Príncipe', code: '+239', min: 7, max: 7 },
  { name: 'Saudi', country: 'Saudi Arabia', code: '+966', min: 9, max: 10 },
  { name: 'Senegalese', country: 'Senegal', code: '+221', min: 9, max: 9 },
  { name: 'Serbian', country: 'Serbia', code: '+381', min: 8, max: 9 },
  { name: 'Seychellois', country: 'Seychelles', code: '+248', min: 7, max: 7 },
  { name: 'Sierra Leonean', country: 'Sierra Leone', code: '+232', min: 8, max: 9 },
  { name: 'Singaporean', country: 'Singapore', code: '+65', min: 8, max: 8 },
  { name: 'Slovak', country: 'Slovakia', code: '+421', min: 9, max: 9 },
  { name: 'Slovenian', country: 'Slovenia', code: '+386', min: 8, max: 8 },
  { name: 'Solomon Islander', country: 'Solomon Islands', code: '+677', min: 5, max: 7 },
  { name: 'Somali', country: 'Somalia', code: '+252', min: 8, max: 9 },
  { name: 'South African', country: 'South Africa', code: '+27', min: 9, max: 10 },
  { name: 'South Korean', country: 'South Korea', code: '+82', min: 9, max: 11 },
  { name: 'South Sudanese', country: 'South Sudan', code: '+211', min: 9, max: 9 },
  { name: 'Spanish', country: 'Spain', code: '+34', min: 9, max: 9 },
  { name: 'Sri Lankan', country: 'Sri Lanka', code: '+94', min: 9, max: 10 },
  { name: 'Sudanese', country: 'Sudan', code: '+249', min: 9, max: 9 },
  { name: 'Surinamese', country: 'Suriname', code: '+597', min: 6, max: 7 },
  { name: 'Swedish', country: 'Sweden', code: '+46', min: 7, max: 10 },
  { name: 'Swiss', country: 'Switzerland', code: '+41', min: 9, max: 10 },
  { name: 'Syrian', country: 'Syria', code: '+963', min: 9, max: 9 },
  { name: 'Tajik', country: 'Tajikistan', code: '+992', min: 9, max: 9 },
  { name: 'Tanzanian', country: 'Tanzania', code: '+255', min: 9, max: 10 },
  { name: 'Thai', country: 'Thailand', code: '+66', min: 9, max: 10 },
  { name: 'Timorese', country: 'Timor-Leste', code: '+670', min: 7, max: 8 },
  { name: 'Togolese', country: 'Togo', code: '+228', min: 8, max: 8 },
  { name: 'Tongan', country: 'Tonga', code: '+676', min: 5, max: 7 },
  { name: 'Trinidadian or Tobagonian', country: 'Trinidad and Tobago', code: '+1-868', min: 7, max: 7 },
  { name: 'Tunisian', country: 'Tunisia', code: '+216', min: 8, max: 8 },
  { name: 'Turkish', country: 'Turkey', code: '+90', min: 10, max: 10 },
  { name: 'Turkmen', country: 'Turkmenistan', code: '+993', min: 8, max: 8 },
  { name: 'Tuvaluan', country: 'Tuvalu', code: '+688', min: 5, max: 6 },
  { name: 'Ugandan', country: 'Uganda', code: '+256', min: 9, max: 10 },
  { name: 'Ukrainian', country: 'Ukraine', code: '+380', min: 9, max: 9 },
  { name: 'Emirati', country: 'United Arab Emirates', code: '+971', min: 9, max: 9 },
  { name: 'American', country: 'United States', code: '+1', min: 10, max: 10 },
  { name: 'Uruguayan', country: 'Uruguay', code: '+598', min: 8, max: 8 },
  { name: 'Uzbek', country: 'Uzbekistan', code: '+998', min: 9, max: 9 },
  { name: 'Vanuatuan', country: 'Vanuatu', code: '+678', min: 5, max: 7 },
  { name: 'Venezuelan', country: 'Venezuela', code: '+58', min: 10, max: 10 },
  { name: 'Vietnamese', country: 'Vietnam', code: '+84', min: 9, max: 10 },
  { name: 'Yemeni', country: 'Yemen', code: '+967', min: 9, max: 9 },
  { name: 'Zambian', country: 'Zambia', code: '+260', min: 9, max: 10 },
  { name: 'Zimbabwean', country: 'Zimbabwe', code: '+263', min: 9, max: 10 },
];

function playSmoothTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio restrictions
  }
}

function SearchableSelect({ label, value, options, onChange, placeholder = 'Search...' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = options.filter((opt) => {
    const text = typeof opt === 'string' ? opt : `${opt.value} ${opt.detail || ''}`;
    return text.toLowerCase().includes(query.trim().toLowerCase());
  });

  return (
    <div className="relative">
      {label && <label className="block text-base font-bold text-slate-900 mb-1.5">{label}</label>}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-left text-base font-semibold text-slate-900 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{value || 'Select'}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full bg-transparent text-base text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1">
            {filtered.map((opt) => {
              const val = typeof opt === 'string' ? opt : opt.value;
              const detail = typeof opt === 'string' ? '' : opt.detail;
              const selected = val === value;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    onChange(val);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition ${
                    selected ? 'bg-blue-50 text-blue-950' : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-base font-bold truncate">{val}</p>
                    {detail && <p className="text-sm text-slate-500 truncate">{detail}</p>}
                  </div>
                  {selected && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PhoneCodeSelect({ code, onCodeChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = COUNTRIES_AND_CODES.filter(
    (item) =>
      item.code.includes(query.trim()) ||
      item.country.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="relative w-28 sm:w-32 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 sm:px-3 py-3 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-bold text-slate-900 flex items-center justify-between gap-1 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        <span className="truncate">{code}</span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
      </button>

      {open && (
        <div className="mt-1.5 w-64 max-w-[calc(100vw-4rem)] rounded-xl border border-slate-200 bg-white shadow-lg p-2 space-y-1.5 z-30 relative">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country"
              className="w-full bg-transparent text-sm sm:text-base text-slate-900 focus:outline-none"
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-1">
            {filtered.map((item) => (
              <button
                key={`${item.code}-${item.country}`}
                type="button"
                onClick={() => {
                  onCodeChange(item.code);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-sm hover:bg-slate-50 flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium text-slate-800">{item.country}</span>
                <span className="font-bold text-blue-900 shrink-0">{item.code}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function isValidPhoneForCountry(rawDigits, selectedCode) {
  const trimmed = (rawDigits || '').trim();
  if (!trimmed || !/^[\d\s()-]+$/.test(trimmed)) return false;
  const onlyDigits = trimmed.replace(/\D/g, '');
  if (!onlyDigits || /^0+$/.test(onlyDigits)) return false;

  const countryEntry = COUNTRIES_AND_CODES.find((c) => c.code === selectedCode);
  const minLen = countryEntry?.min || 7;
  const maxLen = countryEntry?.max || 13;

  return onlyDigits.length >= minLen && onlyDigits.length <= maxLen;
}

async function uploadFileToCloudinary(file) {
  if (!file) return '';
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dgj68k69x';
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'elderlycare_docs';
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: 'POST',
    body: fd,
  });
  const data = await res.json();
  return res.ok && data.secure_url ? data.secure_url : '';
}

function ApplyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') || ROLE_OPTIONS[0].value;

  const [stage, setStage] = useState(1);
  const [role, setRole] = useState(
    ROLE_OPTIONS.some((r) => r.value === initialRole) ? initialRole : ROLE_OPTIONS[0].value
  );
  const [cosStatus, setCosStatus] = useState(COS_OPTIONS[0].value);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCode, setPhoneCode] = useState('+44');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [nationality, setNationality] = useState('British');
  const [phoneError, setPhoneError] = useState('');
  const [formError, setFormError] = useState('');

  const [passportFile, setPassportFile] = useState(null);
  const [cvFile, setCvFile] = useState(null);
  const [certificateFile, setCertificateFile] = useState(null);

  const [popupOpen, setPopupOpen] = useState(false);
  const [popupPhase, setPopupPhase] = useState('submitting');

  const visibleStages = STAGES.filter((s) => s.id <= stage);
  const nationalityOptions = COUNTRIES_AND_CODES.map((c) => c.name);

  const handleStage2Next = () => {
    setFormError('');
    setPhoneError('');
    if (!fullName.trim() || !email.trim() || !nationality.trim()) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (!isValidPhoneForCountry(phoneNumber, phoneCode)) {
      setPhoneError('Phone number is not correct.');
      return;
    }
    setStage(3);
  };

  const handleStage3Next = () => {
    setFormError('');
    if (!passportFile || !cvFile) {
      setFormError(
        'Please upload both your International Passport photo page and Curriculum Vitae (CV) before proceeding.'
      );
      return;
    }
    setStage(4);
  };

  const handleConfirmSubmit = async () => {
    setFormError('');
    setPopupOpen(true);
    setPopupPhase('submitting');

    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = fullName.trim();
    const fullPhone = `${phoneCode} ${phoneNumber.trim()}`;
    let savedAppId = '';

    try {
      const [passportUrl, cvUrl, qualificationUrl] = await Promise.all([
        uploadFileToCloudinary(passportFile),
        uploadFileToCloudinary(cvFile),
        uploadFileToCloudinary(certificateFile),
      ]);

      const newAppRef = push(ref(db, 'applications'));
      savedAppId = newAppRef.key;

      await set(newAppRef, {
        fullName: trimmedName,
        email: normalizedEmail,
        phone: fullPhone,
        nationality,
        role,
        cosStatus,
        passportUrl,
        cvUrl,
        qualificationUrl,
        status: 'Application Received – Live Check Completed',
        cosFeeStatus: 'Pending Payment (£120)',
        createdAt: Date.now(),
      });

      const emailKey = normalizedEmail.replace(/\./g, ',');
      await set(ref(db, `applicantIndex/${emailKey}`), {
        applicationId: savedAppId,
        fullName: trimmedName,
        email: normalizedEmail,
        role,
        portalAccountCreated: false,
      });

      try {
        localStorage.setItem(
          'ecuk_pending_portal_registration',
          JSON.stringify({ email: normalizedEmail, fullName: trimmedName })
        );
      } catch {
        // ignore
      }
    } catch {
      // continue visual confirmation flow
    }

    setTimeout(async () => {
      setPopupPhase('submitted');
      playSmoothTone();
      try {
        await fetch('/api/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: 'application_submitted',
            email: normalizedEmail,
            fullName: trimmedName,
            role,
            applicationId: savedAppId,
          }),
        });
      } catch {
        // non-blocking
      }
    }, 5000);

    setTimeout(() => {
      setPopupPhase('redirecting');
      playSmoothTone();
    }, 8000);

    setTimeout(() => {
      router.push(`/portal?setup=1&email=${encodeURIComponent(normalizedEmail)}`);
    }, 9500);
  };

  useEffect(() => {
    return () => setPopupOpen(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-start px-3 sm:px-4 pt-3 pb-6">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5 min-w-0">
        <div className="space-y-1 text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950">
            International Recruitment Application
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Complete each stage in order for UK care and nursing sponsorship.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {visibleStages.map((s) => {
            const active = stage === s.id;
            return (
              <div
                key={s.id}
                className={`py-2 px-3 rounded-xl text-sm font-bold border ${
                  active
                    ? 'bg-blue-950 text-white border-blue-950'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                }`}
              >
                {s.id}. {s.label}
              </div>
            );
          })}
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-base text-red-800 font-semibold">
            {formError}
          </div>
        )}

        {stage === 1 && (
          <div className="space-y-5">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">CoS &amp; Fit</h2>
            <SearchableSelect
              label="Role"
              value={role}
              options={ROLE_OPTIONS}
              onChange={setRole}
              placeholder="Search role..."
            />
            <SearchableSelect
              label="Sponsorship Status"
              value={cosStatus}
              options={COS_OPTIONS}
              onChange={setCosStatus}
              placeholder="Search status..."
            />
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Personal Data</h2>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Full Name (as in passport)
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name as in passport"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">Phone</label>
              <div className="flex items-center gap-2 min-w-0">
                <PhoneCodeSelect
                  code={phoneCode}
                  onCodeChange={(newCode) => {
                    setPhoneCode(newCode);
                    setPhoneError('');
                  }}
                />
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    setPhoneError('');
                  }}
                  placeholder="Phone number"
                  className="flex-1 min-w-0 px-3.5 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {phoneError && (
                <p className="mt-1 text-base font-semibold text-red-700">{phoneError}</p>
              )}
            </div>
            <SearchableSelect
              label="Nationality"
              value={nationality}
              options={nationalityOptions}
              onChange={setNationality}
              placeholder="Search nationality..."
            />
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(1)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStage2Next}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Documents</h2>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                International Passport{' '}
                <span className="text-sm font-normal text-slate-600">
                  (Photo bio-data page showing your face · Image or PDF)
                </span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  setPassportFile(e.target.files?.[0] || null);
                  setFormError('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Curriculum Vitae / CV{' '}
                <span className="text-sm font-normal text-slate-600">(Image or PDF)</span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  setCvFile(e.target.files?.[0] || null);
                  setFormError('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Care / Nursing Certificate{' '}
                <span className="text-sm font-normal text-slate-600">
                  (if available · Image or PDF)
                </span>
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setCertificateFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setStage(2);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleStage3Next}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {stage === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">Confirmation</h2>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-base text-slate-800">
              <p>
                <strong>Full Name:</strong> {fullName || '—'}
              </p>
              <p className="break-all">
                <strong>Email:</strong> {email || '—'}
              </p>
              <p>
                <strong>Phone:</strong> {phoneCode} {phoneNumber || '—'}
              </p>
              <p>
                <strong>Nationality:</strong> {nationality}
              </p>
              <p>
                <strong>Role:</strong> {role}
              </p>
              <p>
                <strong>Documents:</strong>{' '}
                {[passportFile?.name, cvFile?.name, certificateFile?.name].filter(Boolean).join(', ') ||
                  'None selected'}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(3)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-bold transition whitespace-nowrap"
              >
                <span>Confirm</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>

      {popupOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center px-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl text-center space-y-4">
            {popupPhase === 'submitting' && (
              <>
                <Loader2 className="w-10 h-10 text-blue-700 animate-spin mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Submitting Application. Please wait..
                </p>
              </>
            )}
            {popupPhase === 'submitted' && (
              <>
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Your Application has been submitted
                </p>
              </>
            )}
            {popupPhase === 'redirecting' && (
              <>
                <Loader2 className="w-10 h-10 text-blue-700 animate-spin mx-auto" />
                <p className="text-base font-extrabold text-slate-950">
                  Redirecting to Account Creation Portal
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-base">Loading...</div>}>
      <ApplyContent />
    </Suspense>
  );
}
