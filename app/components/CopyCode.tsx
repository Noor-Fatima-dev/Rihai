"use client";

import { useState } from "react";
import { useT } from "@/app/components/I18n";

export default function CopyCode({ code }: { code: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <code className="rounded-lg bg-stone-100 px-3 py-2 text-xl font-bold tracking-wider">{code}</code>
      <button
        className="text-sm font-medium text-brand underline"
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? t("sum.copied") : t("sum.copy")}
      </button>
    </div>
  );
}
