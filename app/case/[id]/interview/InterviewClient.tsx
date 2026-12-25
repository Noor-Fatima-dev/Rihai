"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { planSave, toBatches, type InterviewQuestion } from "@/lib/interview.ts";
import type { BatchResult } from "@/lib/voice.ts";
import type { Key } from "@/lib/i18n/strings.ts";
import { useT } from "@/app/components/I18n";
import Listen from "@/app/components/Listen";
import { applyToForm } from "@/app/components/formfill";
import { useRecorder } from "@/app/components/useRecorder";
import { Badge, Button, Card, Choice, Notice, inputClass } from "@/app/components/ui";

interface Props {
  caseId: string;
  questions: InterviewQuestion[];
  sources: Record<string, string>;
  /** Speaking sends audio to an AI service, so it needs the family's AI consent. */
  canSpeak: boolean;
}

/**
 * Asks the missing questions a few at a time. The family can speak all their
 * answers at once or tap each one. Questions left blank are asked once more,
 * then recorded as "don't know". Nothing is saved until the person presses Save.
 */
export default function InterviewClient({ caseId, questions, sources: initialSources, canSpeak }: Props) {
  const router = useRouter();
  const t = useT();
  const form = useRef<HTMLFormElement>(null);
  const batches = useMemo(() => toBatches(questions), [questions]);

  const [batchIndex, setBatchIndex] = useState(0);
  const [pass, setPass] = useState<1 | 2>(1);
  const [current, setCurrent] = useState<InterviewQuestion[]>(batches[0] ?? []);
  const [sources, setSources] = useState(initialSources);
  const [fromVoice, setFromVoice] = useState<Set<string>>(new Set());
  const [heard, setHeard] = useState<{ transcript: string; missed: string[] } | null>(null);
  const [problem, setProblem] = useState<Key | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onWav = useCallback(
    async (wav: Blob) => {
      setProblem(null);
      const body = new FormData();
      body.set("audio", wav, "answers.wav");
      body.set("caseId", caseId);
      body.set("ids", JSON.stringify(current.map((q) => q.id)));
      const res = await fetch("/api/voice/batch", { method: "POST", body });
      const reply = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(reply.results)) {
        setProblem("voice.noUnderstand");
        return;
      }
      const used = new Set<string>();
      const missed: string[] = [];
      for (const r of reply.results as BatchResult[]) {
        const q = current.find((x) => x.id === r.id);
        if (!q) continue;
        if (r.ok) {
          applyToForm(form.current, q.id, q.kind, r.value);
          used.add(q.id);
        } else {
          missed.push(q.id);
        }
      }
      setFromVoice((prev) => new Set([...prev, ...used]));
      setHeard({ transcript: reply.transcript ?? "", missed });
      if (used.size === 0) setProblem("voice.noUnderstand");
    },
    [caseId, current],
  );
  const onProblem = useCallback((kind: "no-mic" | "failed") => setProblem(kind === "no-mic" ? "voice.noMic" : "voice.noUnderstand"), []);
  const recorder = useRecorder(45, onWav, onProblem);

  const labelOf = (q: InterviewQuestion, value: string) => {
    const key = q.options?.find((o) => o.value === value)?.labelKey;
    return key ? t(key) : value;
  };

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.current) return;
    setSaving(true);
    setError(null);
    const data = new FormData(form.current);
    const raw: Record<string, string | null> = {};
    for (const q of current) {
      if (q.kind === "date" || q.kind === "number") {
        const text = String(data.get(q.id) ?? "").trim();
        raw[q.id] = data.get(`${q.id}__dk`) === "on" ? "" : text === "" ? null : text;
      } else {
        const v = data.get(q.id);
        raw[q.id] = typeof v === "string" ? v : null;
      }
    }

    const plan = planSave(current, raw, sources, pass === 2);
    if (Object.keys(plan.updates).length > 0) {
      const { error: updateError } = await createClient()
        .from("cases")
        .update({ ...plan.updates, fact_sources: plan.sources, status: "confirmed" })
        .eq("id", caseId);
      if (updateError) {
        setError(updateError.message);
        setSaving(false);
        return;
      }
    }
    setSources(plan.sources);
    setHeard(null);
    setFromVoice(new Set());
    setProblem(null);
    setSaving(false);

    if (plan.unanswered.length > 0) {
      // First time: ask only what is still blank.
      setPass(2);
      setCurrent(plan.unanswered);
      return;
    }
    const next = batchIndex + 1;
    if (next < batches.length) {
      setBatchIndex(next);
      setPass(1);
      setCurrent(batches[next]);
      return;
    }
    router.push(`/case/${caseId}`);
    router.refresh();
  }

  const listenKeys = current.flatMap((q): Key[] => [q.labelKey, ...(q.id === "bailStatus" ? (q.options?.map((o) => o.labelKey) ?? []) : [])]);
  const yesNo: [string, string][] = [["yes", t("yes")], ["no", t("no")], ["", t("unknown")]];

  return (
    <div className="mt-4 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="blue">{t("iv.part", { a: batchIndex + 1, b: batches.length })}</Badge>
      </div>

      <Notice tone={pass === 2 ? "amber" : "blue"}>{pass === 2 ? t("iv.followUp") : t("iv.intro")}</Notice>

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Listen keys={listenKeys} />
          {canSpeak && (
            <button
              type="button"
              onClick={recorder.phase === "recording" ? recorder.stop : recorder.start}
              disabled={recorder.phase === "processing"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${
                recorder.phase === "recording" ? "animate-pulse border-red-600 bg-red-600 text-white" : "border-line bg-white text-brand hover:bg-brand-soft"
              }`}
            >
              <span aria-hidden>🎤</span>
              {recorder.phase === "recording" ? t("voice.recording") : recorder.phase === "processing" ? t("voice.thinking") : t("iv.speakAll")}
            </button>
          )}
        </div>
        {canSpeak && recorder.phase === "idle" && !heard && <p className="text-sm text-muted">{t("iv.speakHint")}</p>}
        {problem && <Notice tone="amber">{t(problem)}</Notice>}
        {heard && (
          <div role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
            <p className="text-muted">
              {t("voice.heard")} <span dir="auto" className="text-foreground">«{heard.transcript}»</span>
            </p>
            <p className="mt-1 font-medium">{t("iv.check")}</p>
          </div>
        )}
      </Card>

      <form ref={form} key={`${batchIndex}-${pass}`} onSubmit={save} className="flex flex-col gap-4">
        {current.map((q) => (
          <Card key={q.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {fromVoice.has(q.id) && <Badge tone="blue">{t("iv.fromVoice")}</Badge>}
              {heard?.missed.includes(q.id) && <Badge tone="amber">{t("iv.notHeard")}</Badge>}
            </div>

            {q.kind === "tri" && <Choice name={q.id} label={t(q.labelKey)} options={yesNo} noDefault />}
            {q.kind === "choice" && (
              <Choice
                name={q.id}
                label={t(q.labelKey)}
                noDefault
                options={[...(q.options ?? []).map((o): [string, string] => [o.value, labelOf(q, o.value)]), ["", t("unknown")]]}
              />
            )}
            {(q.kind === "date" || q.kind === "number") && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={q.id} className="font-semibold">{t(q.labelKey)}</label>
                {q.hintKey && <p className="text-sm text-muted">{t(q.hintKey)}</p>}
                <input
                  id={q.id}
                  name={q.id}
                  type={q.kind === "date" ? "date" : "number"}
                  min={q.kind === "number" ? 0 : undefined}
                  max={q.kind === "number" ? 120 : undefined}
                  className={`${inputClass} ${q.kind === "number" ? "max-w-32" : ""}`}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={`${q.id}__dk`} className="h-4 w-4 accent-[#0f5c4d]" />
                  {t("unknown")}
                </label>
              </div>
            )}
          </Card>
        ))}

        {error && <Notice tone="red">{error}</Notice>}
        <Button type="submit" disabled={saving}>{saving ? t("common.saving") : t("iv.save")}</Button>
      </form>
    </div>
  );
}
