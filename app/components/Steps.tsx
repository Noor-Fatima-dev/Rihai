"use client";

import { useT } from "@/app/components/I18n";

const STEPS = ["fir", "check", "details", "summary"] as const;
export type FamilyStep = (typeof STEPS)[number];

/** Progress through the family flow. */
export function Steps({ current }: { current: FamilyStep }) {
  const t = useT();
  const at = STEPS.indexOf(current);
  return (
    <ol className="mb-5 flex items-center gap-1.5 rounded-full border border-line/70 bg-white/80 px-3 py-2 text-xs shadow-apple backdrop-blur sm:gap-2 sm:px-4 sm:text-sm" aria-label="Progress">
      {STEPS.map((key, i) => (
        <li key={key} className="flex flex-1 items-center gap-1.5 sm:gap-2" aria-current={i === at ? "step" : undefined}>
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition sm:h-7 sm:w-7 sm:text-xs ${
              i < at ? "bg-brand text-white" : i === at ? "border-2 border-brand bg-brand-soft text-brand" : "border border-line text-muted"
            }`}
          >
            {i < at ? "✓" : i + 1}
          </span>
          <span className={`truncate ${i === at ? "font-semibold text-foreground" : "text-muted"}`}>{t(`steps.${key}`)}</span>
          {i < STEPS.length - 1 && <span className={`hidden h-0.5 flex-1 rounded-full sm:block ${i < at ? "bg-brand/40" : "bg-line"}`} />}
        </li>
      ))}
    </ol>
  );
}
