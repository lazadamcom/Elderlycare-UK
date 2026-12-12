import './globals.css';
import LiveSupportWidget from '@/components/LiveSupportWidget';

export const metadata = {
  metadataBase: new URL('https://elderlycare-uk-production.up.railway.app'),
  title: 'Elderlycare UK',
  description: 'Elderlycare UK International Recruitment',
  icons: {
    icon: '/Elderlycarevid/Elderlycareuklogo.png',
    shortcut: '/Elderlycarevid/Elderlycareuklogo.png',
    apple: '/Elderlycarevid/Elderlycareuklogo.png',
  },
  openGraph: {
    title: 'Elderlycare UK',
    description: 'Elderlycare UK International Recruitment',
    images: [
      {
        url: '/Elderlycarevid/Elderlycareuklogo.png',
        alt: 'Elderlycare UK Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Elderlycare UK',
    description: 'Elderlycare UK International Recruitment',
    images: ['/Elderlycarevid/Elderlycareuklogo.png'],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased overflow-x-hidden">
        {children}
        <LiveSupportWidget />
      </body>
    </html>
  );
}
