"use client";

import { useT } from "@/app/components/I18n";

const STEPS = ["fir", "check", "details", "summary"] as const;
export type FamilyStep = (typeof STEPS)[number];

/** Progress through the family flow. */
export function Steps({ current }: { current: FamilyStep }) {
  const t = useT();
  const at = STEPS.indexOf(current);
  return (
    <ol className="mb-6 flex items-center gap-2 text-sm" aria-label="Progress">
      {STEPS.map((key, i) => (
        <li key={key} className="flex flex-1 items-center gap-2" aria-current={i === at ? "step" : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              i < at ? "bg-brand text-white" : i === at ? "border-2 border-brand text-brand" : "border border-line text-muted"
            }`}
          >
            {i < at ? "✓" : i + 1}
          </span>
          <span className={i === at ? "font-semibold" : "text-muted"}>{t(`steps.${key}`)}</span>
          {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" />}
        </li>
      ))}
    </ol>
  );
}
