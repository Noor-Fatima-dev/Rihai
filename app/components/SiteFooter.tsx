"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/app/components/I18n";

/**
 * Global footer. Hidden on /case/[id] where the floating bottom pill nav lives,
 * so the footer never sits behind or interferes with the tabs.
 */
export default function SiteFooter() {
  const pathname = usePathname();
  if (/^\/case\/(?!new(?:\/|$))[^/]+$/.test(pathname)) return null;

  return (
    <footer className="border-t border-line/70 px-4 py-4 text-center text-xs text-muted">
      <T k="footer.note" />{" "}
      <Link href="/how-it-works" className="font-medium text-brand underline"><T k="footer.link" /></Link>
      <span className="sm:hidden">
        {" · "}
        <Link href="/lawyer" className="font-medium text-brand underline"><T k="nav.lawyers" /></Link>
      </span>
    </footer>
  );
}
