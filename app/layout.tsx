import type { Metadata } from "next";
import Link from "next/link";
import { DirSync, LangToggle, T } from "@/app/components/I18n";
import { Geist, Geist_Mono, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoUrdu = Noto_Naskh_Arabic({
  variable: "--font-urdu",
  subsets: ["arabic"],
});

export const metadata: Metadata = {
  title: "Rihai",
  description: "Legal aid for people awaiting trial in Pakistan",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${notoUrdu.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <DirSync />
        <header className="border-b border-line bg-white/70 backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-baseline gap-2">
              <span className="text-xl font-bold text-brand">Rihai</span>
              <span lang="ur" className="text-lg text-muted">رہائی</span>
            </Link>
            <nav className="flex items-center gap-3 whitespace-nowrap text-sm font-medium sm:gap-4">
              <Link href="/case/new" className="text-brand hover:underline"><T k="nav.submit" /></Link>
              <Link href="/track" className="text-muted hover:text-brand"><T k="nav.myCase" /></Link>
              <Link href="/lawyer" className="text-muted hover:text-brand"><T k="nav.lawyers" /></Link>
              <LangToggle />
            </nav>
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
        <footer className="border-t border-line px-4 py-4 text-center text-xs text-muted">
          <T k="footer.note" />{" "}
          <Link href="/how-it-works" className="font-medium text-brand underline"><T k="footer.link" /></Link>
        </footer>
      </body>
    </html>
  );
}
