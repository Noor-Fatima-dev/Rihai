"use client";

import { useState, type ReactNode } from "react";

export type LawyerTab = "case" | "legal" | "messages" | "activity";

const ORDER: LawyerTab[] = ["case", "legal", "messages", "activity"];

const LABELS: Record<LawyerTab, string> = {
  case: "FIR & Facts",
  legal: "Legal & AI",
  messages: "Messages",
  activity: "Activity",
};

function TabIcon({ id, active }: { id: LawyerTab; active: boolean }) {
  const sw = active ? 2.2 : 1.85;
  switch (id) {
    case "case":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8M8 17h5" />
        </svg>
      );
    case "legal":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
          <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
          <path d="M7 21h10M12 3v18M3 7h18" />
        </svg>
      );
    case "messages":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 14a3 3 0 0 1-3 3H8l-5 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3z" />
        </svg>
      );
    case "activity":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      );
  }
}

interface Props {
  checksCount: number;
  messageCount: number;
  casePanel: ReactNode;
  legalPanel: ReactNode;
  messagesPanel: ReactNode;
  activityPanel: ReactNode;
}

export default function LawyerTabs({
  checksCount,
  messageCount,
  casePanel,
  legalPanel,
  messagesPanel,
  activityPanel,
}: Props) {
  const [active, setActive] = useState<LawyerTab>("case");
  const idx = ORDER.indexOf(active);
  const prev = idx > 0 ? ORDER[idx - 1] : null;
  const next = idx < ORDER.length - 1 ? ORDER[idx + 1] : null;

  function go(tab: LawyerTab) {
    setActive(tab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const panels: Record<LawyerTab, ReactNode> = {
    case: casePanel,
    legal: legalPanel,
    messages: messagesPanel,
    activity: activityPanel,
  };

  return (
    <div className="mt-4 flex flex-col gap-4 pb-28 sm:pb-32">
      <div role="tabpanel" aria-label={LABELS[active]} className="flex flex-col gap-4">
        {panels[active]}
      </div>

      {/* Sequential Back / Next buttons */}
      <div className="mt-1 flex items-center justify-between gap-3">
        {prev ? (
          <button
            type="button"
            onClick={() => go(prev)}
            className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-white px-5 py-2.5 text-sm font-semibold text-foreground shadow-apple transition hover:bg-brand-soft/60 active:scale-[0.97]"
          >
            <span aria-hidden>←</span>
            <span>{LABELS[prev]}</span>
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button
            type="button"
            onClick={() => go(next)}
            className="inline-flex items-center gap-2 rounded-full bg-[#0f3529] px-5 py-2.5 text-sm font-semibold text-[#f4f3ec] shadow-sm transition hover:bg-[#164a39] active:scale-[0.97]"
          >
            <span>Next: {LABELS[next]}</span>
            <span aria-hidden>→</span>
          </button>
        )}
      </div>

      {/* Floating horizontal bottom pill-shaped navigation */}
      <nav
        aria-label="Case sections"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]"
      >
        <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-1 rounded-full border border-white/80 bg-white/88 p-1.5 shadow-pill-nav backdrop-blur-xl">
          {ORDER.map((tab) => {
            const isActive = active === tab;
            const badge = tab === "legal" ? checksCount : tab === "messages" ? messageCount : 0;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => go(tab)}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2 text-[11px] font-semibold transition duration-150 active:scale-[0.95] sm:flex-row sm:gap-1.5 sm:py-2.5 sm:text-xs ${
                  isActive
                    ? "bg-[#0f3529] text-[#f4f3ec] shadow-sm"
                    : "text-muted hover:bg-brand-soft/60 hover:text-foreground"
                }`}
              >
                <span className="relative">
                  <TabIcon id={tab} active={isActive} />
                  {badge > 0 && (
                    <span
                      className={`absolute -end-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${
                        isActive
                          ? "bg-[#e8ca74] text-[#0f3529]"
                          : tab === "messages"
                            ? "bg-brand text-white"
                            : "bg-amber-500 text-white"
                      }`}
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </span>
                <span className="truncate leading-tight">{LABELS[tab]}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
