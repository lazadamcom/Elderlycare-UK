import './globals.css';
import Navbar from '@/components/Navbar';
import NewsTicker from '@/components/NewsTicker';
import LiveChat from '@/components/LiveChat';
import Footer from '@/components/Footer';

export const metadata = {
  title: 'Elderlycare UK | Compassionate Care & International Healthcare Careers',
  description:
    'Established in 1945 in Manchester, Elderlycare UK is a Top 100 UK Care Home organisation offering specialist elderly and dementia care and international sponsorship careers.',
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
