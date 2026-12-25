"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { STRINGS, type Key } from "@/lib/i18n/strings.ts";
import { useT } from "@/app/components/I18n";

// ---------- on / off, remembered on this device ----------
const STORE_KEY = "rihai-audio";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const readOn = () => typeof localStorage !== "undefined" && localStorage.getItem(STORE_KEY) === "on";
function setOn(on: boolean) {
  localStorage.setItem(STORE_KEY, on ? "on" : "off");
  listeners.forEach((f) => f());
}
function useAudioOn(): boolean {
  return useSyncExternalStore(subscribe, readOn, () => false);
}

// ---------- which text counts as "a line" ----------
const LINE_TAGS = "p, h1, h2, h3, h4, li, dt, dd, legend, label, td, th, blockquote, summary, figcaption";
// Things that act when tapped: tapping them must do their job, not read.
const ACTS = "a, button, input, select, textarea, [role='button'], [contenteditable='true'], [data-no-listen]";

function lineFor(target: Element): HTMLElement | null {
  // A label that holds a radio button or checkbox (Yes / No, consent boxes) is read AND still acts.
  const label = target.closest("label");
  if (label?.querySelector("input[type='radio'], input[type='checkbox']")) return label as HTMLElement;
  if (target.closest(ACTS)) return null;
  const line = target.closest(LINE_TAGS) as HTMLElement | null;
  if (line) return line;
  // Plain text in a span or div: use the nearest element that has its own text.
  let el: Element | null = target;
  for (let i = 0; el && i < 3; i++, el = el.parentElement) {
    if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 1)) return el as HTMLElement;
  }
  return null;
}

/** What to say: the visible text, without the decoration (required stars, icons, arrows). */
function spokenText(el: HTMLElement): string {
  return el.innerText
    .replace(/[\u{1F300}-\u{1FAFF}\u2190-\u21FF\u25A0-\u25FF\u2600-\u27BF]/gu, " ")
    .replace(/\s\*(?=\s|$)/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 700);
}

const normalise = (s: string) => s.replace(/\s+/g, " ").trim();
const hasArabicScript = (s: string) => /[\u0600-\u06FF]/.test(s);

/**
 * A voice for the language. Browsers often load their voice list a moment
 * after the page, so if it is empty we wait briefly for it instead of deciding
 * there is none. Prefers Pakistan Urdu (ur-PK), which Microsoft Edge provides.
 */
async function findVoice(prefix: string): Promise<SpeechSynthesisVoice | undefined> {
  if (typeof speechSynthesis === "undefined") return undefined;
  const pick = () => {
    const all = speechSynthesis.getVoices();
    return all.find((v) => v.lang.toLowerCase().replace("_", "-") === `${prefix}-pk`) ?? all.find((v) => v.lang.toLowerCase().startsWith(prefix));
  };
  if (speechSynthesis.getVoices().length > 0) return pick();
  await new Promise<void>((resolve) => {
    const done = () => {
      speechSynthesis.removeEventListener("voiceschanged", done);
      resolve();
    };
    speechSynthesis.addEventListener("voiceschanged", done);
    setTimeout(done, 1500);
  });
  return pick();
}

/**
 * Audio mode. When it is on, tapping a line of text reads it aloud and
 * highlights it. Urdu lines that match a pre-made recording play that
 * recording; anything else uses the device's own voice if it has one for the
 * language, and otherwise says so. Buttons and links still do their normal job.
 */
export function AudioModeRoot() {
  const on = useAudioOn();
  const t = useT();
  const [notice, setNotice] = useState<string | null>(null);
  const clips = useRef<Map<string, string>>(new Map()); // exact Urdu text -> recording
  const stopCurrent = useRef<(() => void) | null>(null);

  // Which Urdu lines have a recording, from the manifest written by `npm run audio`.
  useEffect(() => {
    if (!on || clips.current.size > 0) return;
    fetch("/audio/ur/manifest.json")
      .then((r) => (r.ok ? r.json() : {}))
      .then((manifest: Record<string, string>) => {
        for (const key of Object.keys(manifest)) {
          const text = STRINGS.ur[key as Key];
          if (text) clips.current.set(normalise(text), `/audio/ur/${key.replaceAll(":", "_")}.wav`);
        }
      })
      .catch(() => {});
  }, [on]);

  const speak = useCallback(
    async (el: HTMLElement) => {
      const text = spokenText(el);
      if (text.length < 2) return;
      stopCurrent.current?.();
      el.setAttribute("data-reading", "");
      let audio: HTMLAudioElement | null = null;
      const done = () => {
        el.removeAttribute("data-reading");
        if (stopCurrent.current === stop) stopCurrent.current = null;
      };
      const stop = () => {
        audio?.pause();
        if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
        done();
      };
      stopCurrent.current = stop;
      setNotice(null);

      const clip = clips.current.get(normalise(text));
      if (clip) {
        const ok = await new Promise<boolean>((resolve) => {
          audio = new Audio(clip);
          audio.onended = () => resolve(true);
          audio.onerror = () => resolve(false);
          audio.play().catch(() => resolve(false));
        });
        if (ok || stopCurrent.current !== stop) return done();
      }

      const urdu = hasArabicScript(text);
      const voice = await findVoice(urdu ? "ur" : "en");
      if (stopCurrent.current !== stop) return done(); // another line was tapped meanwhile
      if (!voice) {
        setNotice(t(urdu ? "audio.noUrduVoice" : "audio.noVoice"));
        return done();
      }
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    },
    [t],
  );

  useEffect(() => {
    if (!on) return;
    document.body.setAttribute("data-audio", "on");
    const onClick = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element) || target.closest("[data-audio-ui]")) return;
      const line = lineFor(target);
      if (line) void speak(line);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.body.removeAttribute("data-audio");
      stopCurrent.current?.();
    };
  }, [on, speak]);

  if (!on) return null;
  return (
    <div data-audio-ui className="border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <p role="status">
          <span aria-hidden>🔊 </span>
          {notice ?? t("audio.banner")}
        </p>
        <button type="button" className="font-semibold text-brand underline" onClick={() => setOn(false)}>
          {t("audio.off")}
        </button>
      </div>
    </div>
  );
}

/** The header button that turns audio mode on or off. */
export function AudioToggle() {
  const on = useAudioOn();
  const t = useT();
  return (
    <button
      type="button"
      data-audio-ui
      aria-pressed={on}
      onClick={() => setOn(!on)}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
        on ? "border-brand bg-brand text-white" : "border-line bg-white text-brand hover:bg-brand-soft"
      }`}
    >
      <span aria-hidden>🔊</span>
      <span className="hidden sm:inline">{t("audio.toggle")}</span>
      <span className="sr-only sm:hidden">{t("audio.toggle")}</span>
    </button>
  );
}
