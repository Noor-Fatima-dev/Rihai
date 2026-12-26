"use client";

import { useState } from "react";
import { useT } from "@/app/components/I18n";

export default function CopyCode({ code }: { code: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-stone-50/90 px-4 py-3">
      <code className="font-mono text-lg font-bold tracking-[0.08em] text-foreground sm:text-xl">{code}</code>
      <button
        type="button"
        className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-[0.97] ${
          copied ? "bg-emerald-600 text-white" : "bg-white text-brand shadow-xs ring-1 ring-line hover:bg-brand-soft"
        }`}
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? `✓ ${t("sum.copied")}` : t("sum.copy")}
      </button>
    </div>
  );
}
