"use client";

import { useState } from "react";
import { useLang, useT } from "@/app/components/I18n";
import { LISTEN_KEYS, translate, type Key } from "@/lib/i18n/strings.ts";

// Only one thing is spoken at a time.
let stopCurrent: (() => void) | null = null;
let audioIndexPromise: Promise<Record<string, string>> | null = null;

function loadAudioIndex(): Promise<Record<string, string>> {
  if (audioIndexPromise) return audioIndexPromise;
  audioIndexPromise = fetch("/audio/ur/index.json")
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
    .catch(() => ({}));
  return audioIndexPromise;
}

const fallbackFileFor = (key: string) => `/audio/ur/${key.replaceAll(":", "_")}.wav`;

function hasVoice(prefix: string): boolean {
  return typeof speechSynthesis !== "undefined" && speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(prefix));
}

function speakWithBrowser(text: string, langTag: string): Promise<void> {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = langTag;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

/**
 * Reads the given texts aloud. In Urdu it plays the pre-made recordings
 * (public/audio/ur), which need no network call to an AI service and do not
 * depend on the device having an Urdu voice. English uses the browser's voice.
 */
export default function Listen({ keys }: { keys: Key[] }) {
  const lang = useLang();
  const t = useT();
  const [playing, setPlaying] = useState(false);

  async function play() {
    if (playing) {
      stopCurrent?.();
      return;
    }
    stopCurrent?.();
    let stopped = false;
    let audio: HTMLAudioElement | null = null;
    const stop = () => {
      stopped = true;
      audio?.pause();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      setPlaying(false);
    };
    stopCurrent = stop;
    setPlaying(true);

    const playFile = (url: string) =>
      new Promise<boolean>((resolve) => {
        audio = new Audio(url);
        audio.onended = () => resolve(true);
        audio.onerror = () => resolve(false);
        audio.play().catch(() => resolve(false));
      });

    try {
      const index = lang === "ur" ? await loadAudioIndex() : {};
      for (const key of keys) {
        if (stopped) return;
        if (lang === "ur") {
          const indexed = index[key];
          const url = indexed ? `/audio/ur/${indexed}` : LISTEN_KEYS.includes(key) ? fallbackFileFor(key) : null;
          if (url && (await playFile(url))) continue;
        }
        // No recording: use the browser's voice, but only if it has one for this language.
        const tag = lang === "ur" ? "ur-PK" : "en-US";
        if (hasVoice(tag.slice(0, 2))) await speakWithBrowser(translate(lang, key), tag);
      }
    } finally {
      if (!stopped) setPlaying(false);
      if (stopCurrent === stop) stopCurrent = null;
    }
  }

  return (
    <button
      type="button"
      onClick={play}
      aria-pressed={playing}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium ${
        playing ? "border-brand bg-brand text-white" : "border-line bg-white text-brand hover:bg-brand-soft"
      }`}
    >
      <span aria-hidden>{playing ? "■" : "🔊"}</span>
      {playing ? t("voice.stop") : t("voice.listen")}
    </button>
  );
}
