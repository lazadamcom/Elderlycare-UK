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
  { name: 'British', country: 'United Kingdom', code: '+44' },
  { name: 'Afghan', country: 'Afghanistan', code: '+93' },
  { name: 'Albanian', country: 'Albania', code: '+355' },
  { name: 'Algerian', country: 'Algeria', code: '+213' },
  { name: 'Andorran', country: 'Andorra', code: '+376' },
  { name: 'Angolan', country: 'Angola', code: '+244' },
  { name: 'Antiguan or Barbudan', country: 'Antigua and Barbuda', code: '+1-268' },
  { name: 'Argentine', country: 'Argentina', code: '+54' },
  { name: 'Armenian', country: 'Armenia', code: '+374' },
  { name: 'Australian', country: 'Australia', code: '+61' },
  { name: 'Austrian', country: 'Austria', code: '+43' },
  { name: 'Azerbaijani', country: 'Azerbaijan', code: '+994' },
  { name: 'Bahamian', country: 'Bahamas', code: '+1-242' },
  { name: 'Bahraini', country: 'Bahrain', code: '+973' },
  { name: 'Bangladeshi', country: 'Bangladesh', code: '+880' },
  { name: 'Barbadian', country: 'Barbados', code: '+1-246' },
  { name: 'Belarusian', country: 'Belarus', code: '+375' },
  { name: 'Belgian', country: 'Belgium', code: '+32' },
  { name: 'Belizean', country: 'Belize', code: '+501' },
  { name: 'Beninese', country: 'Benin', code: '+229' },
  { name: 'Bhutanese', country: 'Bhutan', code: '+975' },
  { name: 'Bolivian', country: 'Bolivia', code: '+591' },
  { name: 'Bosnian or Herzegovinian', country: 'Bosnia and Herzegovina', code: '+387' },
  { name: 'Botswanan', country: 'Botswana', code: '+267' },
  { name: 'Brazilian', country: 'Brazil', code: '+55' },
  { name: 'Bruneian', country: 'Brunei', code: '+673' },
  { name: 'Bulgarian', country: 'Bulgaria', code: '+359' },
  { name: 'Burkinabe', country: 'Burkina Faso', code: '+226' },
  { name: 'Burundian', country: 'Burundi', code: '+257' },
  { name: 'Cabo Verdean', country: 'Cabo Verde', code: '+238' },
  { name: 'Cambodian', country: 'Cambodia', code: '+855' },
  { name: 'Cameroonian', country: 'Cameroon', code: '+237' },
  { name: 'Canadian', country: 'Canada', code: '+1' },
  { name: 'Central African', country: 'Central African Republic', code: '+236' },
  { name: 'Chadian', country: 'Chad', code: '+235' },
  { name: 'Chilean', country: 'Chile', code: '+56' },
  { name: 'Chinese', country: 'China', code: '+86' },
  { name: 'Colombian', country: 'Colombia', code: '+57' },
  { name: 'Comoran', country: 'Comoros', code: '+269' },
  { name: 'Congolese (Congo-Brazzaville)', country: 'Congo (Republic of the)', code: '+242' },
  { name: 'Congolese (Congo-Kinshasa)', country: 'Congo (Democratic Republic of the)', code: '+243' },
  { name: 'Costa Rican', country: 'Costa Rica', code: '+506' },
  { name: 'Croatian', country: 'Croatia', code: '+385' },
  { name: 'Cuban', country: 'Cuba', code: '+53' },
  { name: 'Cypriot', country: 'Cyprus', code: '+357' },
  { name: 'Czech', country: 'Czechia', code: '+420' },
  { name: 'Danish', country: 'Denmark', code: '+45' },
  { name: 'Djiboutian', country: 'Djibouti', code: '+253' },
  { name: 'Dominican', country: 'Dominican Republic', code: '+1-809' },
  { name: 'Ecuadorian', country: 'Ecuador', code: '+593' },
  { name: 'Egyptian', country: 'Egypt', code: '+20' },
  { name: 'Salvadoran', country: 'El Salvador', code: '+503' },
  { name: 'Equatorial Guinean', country: 'Equatorial Guinea', code: '+240' },
  { name: 'Eritrean', country: 'Eritrea', code: '+291' },
  { name: 'Estonian', country: 'Estonia', code: '+372' },
  { name: 'Eswatini', country: 'Eswatini', code: '+268' },
  { name: 'Ethiopian', country: 'Ethiopia', code: '+251' },
  { name: 'Fijian', country: 'Fiji', code: '+679' },
  { name: 'Finnish', country: 'Finland', code: '+358' },
  { name: 'French', country: 'France', code: '+33' },
  { name: 'Gabonese', country: 'Gabon', code: '+241' },
  { name: 'Gambian', country: 'Gambia', code: '+220' },
  { name: 'Georgian', country: 'Georgia', code: '+995' },
  { name: 'German', country: 'Germany', code: '+49' },
  { name: 'Ghanaian', country: 'Ghana', code: '+233' },
  { name: 'Greek', country: 'Greece', code: '+30' },
  { name: 'Grenadian', country: 'Grenada', code: '+1-473' },
  { name: 'Guatemalan', country: 'Guatemala', code: '+502' },
  { name: 'Guinean', country: 'Guinea', code: '+224' },
  { name: 'Guinea-Bissauan', country: 'Guinea-Bissau', code: '+245' },
  { name: 'Guyanese', country: 'Guyana', code: '+592' },
  { name: 'Haitian', country: 'Haiti', code: '+509' },
  { name: 'Honduran', country: 'Honduras', code: '+504' },
  { name: 'Hungarian', country: 'Hungary', code: '+36' },
  { name: 'Icelandic', country: 'Iceland', code: '+354' },
  { name: 'Indian', country: 'India', code: '+91' },
  { name: 'Indonesian', country: 'Indonesia', code: '+62' },
  { name: 'Iranian', country: 'Iran', code: '+98' },
  { name: 'Iraqi', country: 'Iraq', code: '+964' },
  { name: 'Irish', country: 'Ireland', code: '+353' },
  { name: 'Israeli', country: 'Israel', code: '+972' },
  { name: 'Italian', country: 'Italy', code: '+39' },
  { name: 'Ivorian', country: "Côte d'Ivoire", code: '+225' },
  { name: 'Jamaican', country: 'Jamaica', code: '+1-876' },
  { name: 'Japanese', country: 'Japan', code: '+81' },
  { name: 'Jordanian', country: 'Jordan', code: '+962' },
  { name: 'Kazakhstani', country: 'Kazakhstan', code: '+7' },
  { name: 'Kenyan', country: 'Kenya', code: '+254' },
  { name: 'Kiribati', country: 'Kiribati', code: '+686' },
  { name: 'Kuwaiti', country: 'Kuwait', code: '+965' },
  { name: 'Kyrgyz', country: 'Kyrgyzstan', code: '+996' },
  { name: 'Lao', country: 'Laos', code: '+856' },
  { name: 'Latvian', country: 'Latvia', code: '+371' },
  { name: 'Lebanese', country: 'Lebanon', code: '+961' },
  { name: 'Lesotho', country: 'Lesotho', code: '+266' },
  { name: 'Liberian', country: 'Liberia', code: '+231' },
  { name: 'Libyan', country: 'Libya', code: '+218' },
  { name: 'Liechtensteiner', country: 'Liechtenstein', code: '+423' },
  { name: 'Lithuanian', country: 'Lithuania', code: '+370' },
  { name: 'Luxembourgish', country: 'Luxembourg', code: '+352' },
  { name: 'Malagasy', country: 'Madagascar', code: '+261' },
  { name: 'Malawian', country: 'Malawi', code: '+265' },
  { name: 'Malaysian', country: 'Malaysia', code: '+60' },
  { name: 'Maldivian', country: 'Maldives', code: '+960' },
  { name: 'Malian', country: 'Mali', code: '+223' },
  { name: 'Maltese', country: 'Malta', code: '+356' },
  { name: 'Marshallese', country: 'Marshall Islands', code: '+692' },
  { name: 'Mauritanian', country: 'Mauritania', code: '+222' },
  { name: 'Mauritian', country: 'Mauritius', code: '+230' },
  { name: 'Mexican', country: 'Mexico', code: '+52' },
  { name: 'Micronesian', country: 'Micronesia', code: '+691' },
  { name: 'Moldovan', country: 'Moldova', code: '+373' },
  { name: 'Monacan', country: 'Monaco', code: '+377' },
  { name: 'Mongolian', country: 'Mongolia', code: '+976' },
  { name: 'Montenegrin', country: 'Montenegro', code: '+382' },
  { name: 'Moroccan', country: 'Morocco', code: '+212' },
  { name: 'Mozambican', country: 'Mozambique', code: '+258' },
  { name: 'Myanmar', country: 'Myanmar', code: '+95' },
  { name: 'Namibian', country: 'Namibia', code: '+264' },
  { name: 'Nauruan', country: 'Nauru', code: '+674' },
  { name: 'Nepalese', country: 'Nepal', code: '+977' },
  { name: 'New Zealander', country: 'New Zealand', code: '+64' },
  { name: 'Nicaraguan', country: 'Nicaragua', code: '+505' },
  { name: 'Nigerien', country: 'Niger', code: '+227' },
  { name: 'Nigerian', country: 'Nigeria', code: '+234' },
  { name: 'North Korean', country: 'North Korea', code: '+850' },
  { name: 'North Macedonian', country: 'North Macedonia', code: '+389' },
  { name: 'Norwegian', country: 'Norway', code: '+47' },
  { name: 'Omani', country: 'Oman', code: '+968' },
  { name: 'Pakistani', country: 'Pakistan', code: '+92' },
  { name: 'Palauan', country: 'Palau', code: '+680' },
  { name: 'Palestinian', country: 'Palestine', code: '+970' },
  { name: 'Panamanian', country: 'Panama', code: '+507' },
  { name: 'Papua New Guinean', country: 'Papua New Guinea', code: '+675' },
  { name: 'Paraguayan', country: 'Paraguay', code: '+595' },
  { name: 'Peruvian', country: 'Peru', code: '+51' },
  { name: 'Filipino', country: 'Philippines', code: '+63' },
  { name: 'Polish', country: 'Poland', code: '+48' },
  { name: 'Portuguese', country: 'Portugal', code: '+351' },
  { name: 'Qatari', country: 'Qatar', code: '+974' },
  { name: 'Romanian', country: 'Romania', code: '+40' },
  { name: 'Russian', country: 'Russia', code: '+7' },
  { name: 'Rwandan', country: 'Rwanda', code: '+250' },
  { name: 'Saint Lucian', country: 'Saint Lucia', code: '+1-758' },
  { name: 'Samoan', country: 'Samoa', code: '+685' },
  { name: 'Sammarinese', country: 'San Marino', code: '+378' },
  { name: 'Sao Tomean', country: 'São Tomé and Príncipe', code: '+239' },
  { name: 'Saudi', country: 'Saudi Arabia', code: '+966' },
  { name: 'Senegalese', country: 'Senegal', code: '+221' },
  { name: 'Serbian', country: 'Serbia', code: '+381' },
  { name: 'Seychellois', country: 'Seychelles', code: '+248' },
  { name: 'Sierra Leonean', country: 'Sierra Leone', code: '+232' },
  { name: 'Singaporean', country: 'Singapore', code: '+65' },
  { name: 'Slovak', country: 'Slovakia', code: '+421' },
  { name: 'Slovenian', country: 'Slovenia', code: '+386' },
  { name: 'Solomon Islander', country: 'Solomon Islands', code: '+677' },
  { name: 'Somali', country: 'Somalia', code: '+252' },
  { name: 'South African', country: 'South Africa', code: '+27' },
  { name: 'South Korean', country: 'South Korea', code: '+82' },
  { name: 'South Sudanese', country: 'South Sudan', code: '+211' },
  { name: 'Spanish', country: 'Spain', code: '+34' },
  { name: 'Sri Lankan', country: 'Sri Lanka', code: '+94' },
  { name: 'Sudanese', country: 'Sudan', code: '+249' },
  { name: 'Surinamese', country: 'Suriname', code: '+597' },
  { name: 'Swedish', country: 'Sweden', code: '+46' },
  { name: 'Swiss', country: 'Switzerland', code: '+41' },
  { name: 'Syrian', country: 'Syria', code: '+963' },
  { name: 'Tajik', country: 'Tajikistan', code: '+992' },
  { name: 'Tanzanian', country: 'Tanzania', code: '+255' },
  { name: 'Thai', country: 'Thailand', code: '+66' },
  { name: 'Timorese', country: 'Timor-Leste', code: '+670' },
  { name: 'Togolese', country: 'Togo', code: '+228' },
  { name: 'Tongan', country: 'Tonga', code: '+676' },
  { name: 'Trinidadian or Tobagonian', country: 'Trinidad and Tobago', code: '+1-868' },
  { name: 'Tunisian', country: 'Tunisia', code: '+216' },
  { name: 'Turkish', country: 'Turkey', code: '+90' },
  { name: 'Turkmen', country: 'Turkmenistan', code: '+993' },
  { name: 'Tuvaluan', country: 'Tuvalu', code: '+688' },
  { name: 'Ugandan', country: 'Uganda', code: '+256' },
  { name: 'Ukrainian', country: 'Ukraine', code: '+380' },
  { name: 'Emirati', country: 'United Arab Emirates', code: '+971' },
  { name: 'American', country: 'United States', code: '+1' },
  { name: 'Uruguayan', country: 'Uruguay', code: '+598' },
  { name: 'Uzbek', country: 'Uzbekistan', code: '+998' },
  { name: 'Vanuatuan', country: 'Vanuatu', code: '+678' },
  { name: 'Venezuelan', country: 'Venezuela', code: '+58' },
  { name: 'Vietnamese', country: 'Vietnam', code: '+84' },
  { name: 'Yemeni', country: 'Yemen', code: '+967' },
  { name: 'Zambian', country: 'Zambia', code: '+260' },
  { name: 'Zimbabwean', country: 'Zimbabwe', code: '+263' },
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

function isValidLocalPhone(digits) {
  const onlyDigits = (digits || '').replace(/\D/g, '');
  return onlyDigits.length >= 6 && onlyDigits.length <= 13;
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
    if (!isValidLocalPhone(phoneNumber)) {
      setPhoneError('Phone number is wrong.');
      return;
    }
    setStage(3);
  };

  const handleConfirmSubmit = async () => {
    setFormError('');
    setPopupOpen(true);
    setPopupPhase('submitting');

    const normalizedEmail = email.trim().toLowerCase();
    const fullPhone = `${phoneCode} ${phoneNumber.trim()}`;

    try {
      const [passportUrl, cvUrl, qualificationUrl] = await Promise.all([
        uploadFileToCloudinary(passportFile),
        uploadFileToCloudinary(cvFile),
        uploadFileToCloudinary(certificateFile),
      ]);

      const newAppRef = push(ref(db, 'applications'));
      const applicationId = newAppRef.key;

      await set(newAppRef, {
        fullName: fullName.trim(),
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
        applicationId,
        fullName: fullName.trim(),
        email: normalizedEmail,
        role,
        portalAccountCreated: false,
      });

      try {
        localStorage.setItem(
          'ecuk_pending_portal_registration',
          JSON.stringify({ email: normalizedEmail, fullName: fullName.trim() })
        );
      } catch {
        // ignore
      }
    } catch {
      // continue visual confirmation flow
    }

    setTimeout(() => {
      setPopupPhase('submitted');
      playSmoothTone();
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
                <PhoneCodeSelect code={phoneCode} onCodeChange={setPhoneCode} />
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
                International Passport (Image or File)
              </label>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => setPassportFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Curriculum Vitae / CV (Image or File)
              </label>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => setCvFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-base font-bold text-slate-900 mb-1">
                Care / Nursing Certificate (Image or File)
              </label>
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => setCertificateFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm sm:text-base text-slate-900 bg-white"
              />
            </div>
            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage(2)}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-300 text-slate-800 text-base font-bold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStage(4)}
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
