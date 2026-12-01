import type { Metadata } from "next";
import { IBM_Plex_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-sans",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-serif",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Atlas Produksi Bawang Merah — Provinsi Lampung",
  description:
    "Peta web interaktif produksi dan luas panen bawang merah 15 kabupaten/kota di Provinsi Lampung berbasis data spasial QGIS dan BPS.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${newsreader.variable} ${ibmPlexMono.variable}`}>
      <body className="bg-[#F7F5F0] font-sans text-[#1C1917] antialiased selection:bg-[#8F2D2D]/15 selection:text-[#641B26]">
        {children}
      </body>
    </html>
  );
}
