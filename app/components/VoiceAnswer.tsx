"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/app/components/I18n";
import { blobToWav16k } from "@/lib/audio.ts";
import { translate, type Key } from "@/lib/i18n/strings.ts";
import type { VoiceKind } from "@/lib/voice.ts";
import { Button, Notice } from "@/app/components/ui";

interface Props {
  caseId: string;
  /** Name of the form field this answers. */
  name: string;
  kind: VoiceKind;
  /** The question, as a string key. The English wording is sent to the model. */
  questionKey: Key;
  /** For "choice": allowed values and the string key that labels each. */
  options?: { value: string; labelKey: Key }[];
}

type State =
  | { phase: "idle" }
  | { phase: "recording" }
  | { phase: "thinking" }
  | { phase: "confirm"; transcript: string; value: string }
  | { phase: "error"; message: Key };

const MAX_SECONDS = 12;

/** Put an answer into the form field it belongs to, as if the person had tapped it. */
function applyToForm(from: HTMLElement | null, name: string, kind: VoiceKind, value: string) {
  const form = from?.closest("form");
  if (!form) return;
  if (kind === "tri" || kind === "choice") {
    form.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)?.click();
    return;
  }
  const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!input) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * A microphone button for one question. The person speaks, we show what was
 * understood, and only after they confirm is the answer put in the form.
 * The audio is sent for understanding and is not stored.
 */
export default function VoiceAnswer({ caseId, name, kind, questionKey, options }: Props) {
  const t = useT();
  const [state, setState] = useState<State>({ phase: "idle" });
  const button = useRef<HTMLButtonElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  function labelFor(value: string): string {
    if (value === "") return t("unknown");
    if (kind === "tri") return t(value === "yes" ? "yes" : "no");
    if (kind === "choice") {
      const key = options?.find((o) => o.value === value)?.labelKey;
      return key ? t(key) : value;
    }
    return value;
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setState({ phase: "error", message: "voice.noMic" });
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setState({ phase: "error", message: "voice.noMic" });
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      if (timer.current) clearTimeout(timer.current);
      setState({ phase: "thinking" });
      try {
        const wav = await blobToWav16k(new Blob(chunks, { type: rec.mimeType }));
        const body = new FormData();
        body.set("audio", wav, "answer.wav");
        body.set("caseId", caseId);
        body.set("kind", kind);
        body.set("question", translate("en", questionKey));
        body.set("options", JSON.stringify(options?.map((o) => o.value) ?? []));
        const res = await fetch("/api/voice", { method: "POST", body });
        const reply = await res.json().catch(() => ({}));
        if (!res.ok) return setState({ phase: "error", message: "voice.noUnderstand" });
        if (reply.ok) return setState({ phase: "confirm", transcript: reply.transcript ?? "", value: reply.value });
        setState({ phase: "error", message: reply.reason === "bad_date" || reply.reason === "future" ? "voice.fullDate" : "voice.noUnderstand" });
      } catch {
        setState({ phase: "error", message: "voice.noUnderstand" });
      }
    };
    rec.start();
    setState({ phase: "recording" });
    timer.current = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_SECONDS * 1000);
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        ref={button}
        type="button"
        onClick={state.phase === "recording" ? stop : start}
        disabled={state.phase === "thinking"}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
          state.phase === "recording" ? "animate-pulse border-red-600 bg-red-600 text-white" : "border-line bg-white text-brand hover:bg-brand-soft"
        }`}
      >
        <span aria-hidden>🎤</span>
        {state.phase === "recording" ? t("voice.recording") : state.phase === "thinking" ? t("voice.thinking") : t("voice.speak")}
      </button>

      {state.phase === "confirm" && (
        <div role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
          <p className="text-muted">
            {t("voice.heard")} <span dir="auto" className="text-foreground">«{state.transcript}»</span>
          </p>
          <p className="mt-1 text-base font-semibold">
            {t("voice.answer")} {labelFor(state.value)}
          </p>
          <p className="mt-1 text-muted">{t("voice.isRight")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              className="!px-4 !py-2"
              onClick={() => {
                applyToForm(button.current, name, kind, state.value);
                setState({ phase: "idle" });
              }}
            >
              {t("voice.yesRight")}
            </Button>
            <Button type="button" variant="secondary" className="!px-4 !py-2" onClick={() => setState({ phase: "idle" })}>
              {t("voice.again")}
            </Button>
          </div>
        </div>
      )}

      {state.phase === "error" && <Notice tone="amber">{t(state.message)}</Notice>}
    </div>
  );
}
