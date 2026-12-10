import "./globals.css";
import Navbar from "@/components/Navbar";
import LiveChat from "@/components/LiveChat";

export const metadata = {
  title: "Elderlycare UK | Nursing, Elderly Care & Medical Jobs (CoS Available)",
  description:
    "Explore 300+ UK nursing, elderly care, and medical roles with Certificate of Sponsorship (CoS) support, automated applications, and 24/7 candidate assistance.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-[#F4F7FA] text-slate-900 antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <LiveChat />
      </body>
    </html>
  );
}
