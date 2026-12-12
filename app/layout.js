import './globals.css';
import Navbar from '@/components/Navbar';
import NewsTicker from '@/components/NewsTicker';
import LiveChat from '@/components/LiveChat';
import Footer from '@/components/Footer';

export const metadata = {
  metadataBase: new URL('https://elderlycare-uk-production.up.railway.app'),
  title: 'Elderlycare UK',
  description: 'Elderlycare UK International Recruitment & Care Services',
  icons: {
    icon: '/Elderlycarevid/Elderlycareuklogo.png',
    apple: '/Elderlycarevid/Elderlycareuklogo.png',
  },
  openGraph: {
    title: 'Elderlycare UK',
    description: 'Elderlycare UK International Recruitment & Care Services',
    images: [
      {
        url: '/Elderlycarevid/Elderlycareuklogo.png',
        alt: 'Elderlycare UK Official Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Elderlycare UK',
    description: 'Elderlycare UK International Recruitment & Care Services',
    images: ['/Elderlycarevid/Elderlycareuklogo.png'],
  },
};


export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        <NewsTicker />
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        <LiveChat />
      </body>
    </html>
  );
}
