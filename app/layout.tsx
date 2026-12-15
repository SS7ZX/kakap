// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "@/components/ServiceWorker";

const headingFont = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-heading",
  display: "swap",
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Kara (Kasir Suara) - Catat Penjualan, Stok & Kasbon Cukup Bicara",
  description:
    "Aplikasi kasir suara untuk warung dan UMKM mikro. Catat penjualan, pantau stok, kelola kasbon, dan buka etalase warung tanpa repot mengetik.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#0F2942",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`${headingFont.variable} ${bodyFont.variable}`}>
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F2942] antialiased selection:bg-[#0F766E]/20">
        <ServiceWorker />
        {children}
      </body>
    </html>
  );
}