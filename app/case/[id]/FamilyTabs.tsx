"use client";

import { useState, type ReactNode } from "react";
import { translate, type Key, type Lang } from "@/lib/i18n/strings.ts";

export type FamilyTab = "overview" | "details" | "messages" | "progress";

const ORDER: FamilyTab[] = ["overview", "details", "messages", "progress"];

function TabIcon({ id, active }: { id: FamilyTab; active: boolean }) {
  const sw = active ? 2.2 : 1.85;
  switch (id) {
    case "overview":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20v-9.5z" />
          <path d="M9.5 21.5V14h5v7.5" />
        </svg>
      );
    case "details":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8M8 17h5" />
        </svg>
      );
    case "messages":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 14a3 3 0 0 1-3 3H8l-5 4V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3z" />
        </svg>
      );
    case "progress":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
  }
}

interface Props {
  lang: Lang;
  messageCount: number;
  missingCount: number;
  overview: ReactNode;
  details: ReactNode;
  messages: ReactNode;
  progress: ReactNode;
}

export default function FamilyTabs({
  lang,
  messageCount,
  missingCount,
  overview,
  details,
  messages,
  progress,
}: Props) {
  const [active, setActive] = useState<FamilyTab>("overview");
  const t = (key: Key) => translate(lang, key);
  const idx = ORDER.indexOf(active);
  const prev = idx > 0 ? ORDER[idx - 1] : null;
  const next = idx < ORDER.length - 1 ? ORDER[idx + 1] : null;
  const isRtl = lang === "ur";

  function go(tab: FamilyTab) {
    setActive(tab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const panels: Record<FamilyTab, ReactNode> = {
    overview,
    details,
    messages,
    progress,
  };

  return (
    <div className="flex flex-col gap-4 pb-28 sm:pb-32">
      <div role="tabpanel" aria-label={t(`tab.${active}`)} className="flex flex-col gap-4">
        {panels[active]}
      </div>

      {/* Sequential Back / Next step navigation */}
      <div className="mt-1 flex items-center justify-between gap-3">
        {prev ? (
          <button
            type="button"
            onClick={() => go(prev)}
            className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-white px-5 py-2.5 text-sm font-semibold text-foreground shadow-apple transition hover:bg-brand-soft/60 active:scale-[0.97]"
          >
            <span aria-hidden>{isRtl ? "→" : "←"}</span>
            <span>{t(`tab.${prev}`)}</span>
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button
            type="button"
            onClick={() => go(next)}
            className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-dark active:scale-[0.97]"
          >
            <span>{t("tab.next")}: {t(`tab.${next}`)}</span>
            <span aria-hidden>{isRtl ? "←" : "→"}</span>
          </button>
        )}
      </div>

      {/* Floating horizontal bottom pill-shaped navigation */}
      <nav
        aria-label={t("sum.where")}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]"
      >
        <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-1 rounded-full border border-white/80 bg-white/88 p-1.5 shadow-pill-nav backdrop-blur-xl">
          {ORDER.map((tab) => {
            const isActive = active === tab;
            const badge = tab === "messages" ? messageCount : tab === "details" ? missingCount : 0;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => go(tab)}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 py-2 text-[11px] font-semibold transition duration-150 active:scale-[0.95] sm:flex-row sm:gap-1.5 sm:py-2.5 sm:text-xs ${
                  isActive
                    ? "bg-brand text-white shadow-sm"
                    : "text-muted hover:bg-brand-soft/60 hover:text-brand"
                }`}
              >
                <span className="relative">
                  <TabIcon id={tab} active={isActive} />
                  {badge > 0 && (
                    <span
                      className={`absolute -end-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none ${
                        isActive ? "bg-white text-brand" : tab === "messages" ? "bg-brand text-white" : "bg-amber-500 text-white"
                      }`}
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </span>
                <span className="truncate leading-tight">{t(`tab.${tab}`)}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
