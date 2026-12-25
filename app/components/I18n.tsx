"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { isLang, translate, type Key, type Lang } from "@/lib/i18n/strings.ts";

// The chosen language lives in a cookie, so server components (the case
// summary) can read it too. Client components read it through this store.
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const read = (): Lang => {
  const m = /(?:^|; )rihai-lang=(\w+)/.exec(document.cookie);
  return m && isLang(m[1]) ? m[1] : "en";
};

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => "en");
}

export function useT() {
  const lang = useLang();
  return useCallback((key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

/** Translated text, for use inside server components. */
export function T({ k, vars }: { k: Key; vars?: Record<string, string | number> }) {
  return <>{useT()(k, vars)}</>;
}

/** Keeps <html lang> and <html dir> in step with the chosen language. */
export function DirSync() {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
  }, [lang]);
  return null;
}

export function LangToggle() {
  const lang = useLang();
  const router = useRouter();
  return (
    <button
      type="button"
      className="rounded-full border border-line bg-white px-3 py-1 text-sm font-semibold text-brand hover:bg-brand-soft"
      aria-label={lang === "en" ? "اردو میں دیکھیں" : "View in English"}
      onClick={() => {
        const next: Lang = lang === "en" ? "ur" : "en";
        document.cookie = `rihai-lang=${next}; path=/; max-age=31536000; samesite=lax`;
        listeners.forEach((f) => f());
        router.refresh();
      }}
    >
      {lang === "en" ? "اردو" : "English"}
    </button>
  );
}
