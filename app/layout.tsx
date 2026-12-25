import type { Metadata } from "next";
import Link from "next/link";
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
        <header className="border-b border-line bg-white/70 backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-baseline gap-2">
              <span className="text-xl font-bold text-brand">Rihai</span>
              <span lang="ur" className="text-lg text-muted">رہائی</span>
            </Link>
            <nav className="flex items-center gap-3 whitespace-nowrap text-sm font-medium sm:gap-4">
              <Link href="/case/new" className="text-brand hover:underline">Submit<span className="hidden sm:inline"> a case</span></Link>
              <Link href="/track" className="text-muted hover:text-brand">My case</Link>
              <Link href="/lawyer" className="text-muted hover:text-brand">Lawyers</Link>
            </nav>
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
        <footer className="border-t border-line px-4 py-4 text-center text-xs text-muted">
          Rihai helps people understand their case. It is not legal advice, does not decide guilt and
          cannot promise release. A lawyer reviews every case.{" "}
          <Link href="/how-it-works" className="font-medium text-brand underline">How we use AI and your data</Link>
        </footer>
      </body>
    </html>
  );
}
