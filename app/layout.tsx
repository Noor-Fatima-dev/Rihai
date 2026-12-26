import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { AudioModeRoot, AudioToggle } from "@/app/components/AudioMode";
import { DirSync, LangToggle, T } from "@/app/components/I18n";
import SiteFooter from "@/app/components/SiteFooter";
import "./globals.css";

// Fonts are served from our own files, so the app looks the same offline or
// behind a proxy and makes no request to Google Fonts.
const notoUrdu = localFont({
  variable: "--font-urdu",
  display: "swap",
  src: [
    { path: "../node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata: Metadata = {
  title: { default: "Rihai · legal aid for people awaiting trial", template: "%s · Rihai" },
  description:
    "Upload an FIR, understand the case in simple Urdu or English, and reach a legal aid lawyer who sees the most urgent cases first.",
  applicationName: "Rihai",
  openGraph: {
    title: "Rihai",
    description: "Help for families of people waiting for trial in Pakistan.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#0f5c4d" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${notoUrdu.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <DirSync />
        <a
          href="#main"
          className="sr-only z-50 rounded bg-white px-3 py-2 font-semibold text-brand focus:not-sr-only focus:absolute focus:start-2 focus:top-2"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-line/70 bg-white/80 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-full items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:max-w-[80vw]">
            <Link href="/" className="flex shrink-0 items-baseline gap-2">
              <span className="text-xl font-bold tracking-tight text-brand">Rihai</span>
              <span lang="ur" className="text-base text-muted sm:text-lg">رہائی</span>
            </Link>
            <nav className="flex items-center gap-2 whitespace-nowrap text-sm font-medium sm:gap-3">
              <Link href="/case/new" className="hidden text-brand hover:underline sm:inline"><T k="nav.submit" /></Link>
              <Link href="/track" className="hidden text-muted hover:text-brand sm:inline"><T k="nav.myCase" /></Link>
              <Link href="/lawyer" className="hidden text-muted hover:text-brand sm:inline"><T k="nav.lawyers" /></Link>
              <LangToggle />
              <AudioToggle />
            </nav>
          </div>
        </header>
        <AudioModeRoot />
        <div id="main" className="flex flex-1 flex-col">{children}</div>
        <Suspense fallback={null}>
          <SiteFooter />
        </Suspense>
      </body>
    </html>
  );
}
