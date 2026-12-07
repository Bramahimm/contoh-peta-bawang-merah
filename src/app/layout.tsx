import type { Metadata } from "next";
import { IBM_Plex_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Atlas Tematik Bawang Merah — Provinsi Lampung",
  description:
    "WebGIS komparatif 3 skala data spasial (Nominal, Rasio Absolut Produksi, dan Rasio Relatif Produktivitas) bawang merah di 15 kabupaten/kota Provinsi Lampung.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${newsreader.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable}`}>
      <body className="font-sans antialiased selection:bg-[#9E2A2B]/15 selection:text-[#1B1E1C]">
        {children}
      </body>
    </html>
  );
}
