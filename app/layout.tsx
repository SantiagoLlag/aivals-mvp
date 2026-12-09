import "./globals.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
import SiteHeader from "@/components/SiteHeader";
import { LangProvider } from "@/components/LangProvider";
import { getLang, getServerT } from "@/lib/i18n-server";
import { FLAGS } from "@/lib/flags";
import { isDemoMode } from "@/lib/demo/mode";
import { DemoBanner, DemoProvider } from "@/components/Demo";
import AppShell from "@/components/AppShell";

// Tipografía del design language: Plex Sans (UI/datos), Plex Mono (datos de instrumento),
// Newsreader italic (solo la cita-resumen humana). Pesos contenidos: 400 y 500/600.
// Fuentes servidas desde el repo (app/fonts, licencia SIL OFL 1.1): el build no depende de Google Fonts.
// Plex Sans y Newsreader son variables; Plex Mono trae un archivo por peso. Solo el subconjunto latin.
const plexSans = localFont({ src: "./fonts/plex-sans-var.woff2", weight: "400 600", variable: "--font-plex-sans", display: "swap" });
const plexMono = localFont({
  src: [
    { path: "./fonts/plex-mono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/plex-mono-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-plex-mono",
  display: "swap",
});
const newsreader = localFont({ src: "./fonts/newsreader-italic-var.woff2", weight: "400 500", style: "italic", variable: "--font-newsreader", display: "swap", adjustFontFallback: false });

export function generateMetadata(): Metadata {
  const { t } = getServerT();
  return {
    title: t("Aivals — Evaluación de talento", "Aivals — Talent assessment"),
    description: t(
      "Evaluación de talento asistida por IA. La IA amplifica al psicólogo, no lo reemplaza.",
      "AI-assisted talent assessment. AI amplifies the psychologist, it doesn't replace them."
    ),
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = getLang();
  const demo = isDemoMode();
  return (
    <html lang={lang} className={`${plexSans.variable} ${plexMono.variable} ${newsreader.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <LangProvider lang={lang}>
          <DemoProvider demo={demo}>
            <AppShell vitrinaOn={FLAGS.vitrina} chrome={<><SiteHeader i18nOn={FLAGS.i18n} />{demo && <DemoBanner />}</>}>
              {children}
            </AppShell>
          </DemoProvider>
        </LangProvider>
      </body>
    </html>
  );
}
