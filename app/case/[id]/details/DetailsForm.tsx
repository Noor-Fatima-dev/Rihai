"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { splitSections, text, tri, triValue } from "@/lib/forms.ts";
import type { CaseRow } from "@/lib/cases.ts";
import type { Key } from "@/lib/i18n/strings.ts";
import { useLang, useT } from "@/app/components/I18n";
import Listen from "@/app/components/Listen";
import VoiceAnswer from "@/app/components/VoiceAnswer";
import { Button, Card, Choice, Notice, inputClass } from "@/app/components/ui";

export default function DetailsForm({ row }: { row: CaseRow }) {
  const router = useRouter();
  const lang = useLang();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // If the FIR was not read, the police station and sections are asked here.
  const askFir = row.sections.length === 0;
  // Speaking sends audio to an AI service, so it needs the family's AI consent.
  const canSpeak = Boolean(row.consent_ai_at);
  const isRtl = lang === "ur";

  const stepKeys: Key[] = askFir ? ["details.fromFir", "details.arrest", "details.person"] : ["details.arrest", "details.person"];
  const [step, setStep] = useState(0);
  const lastStep = stepKeys.length - 1;
  const activeKey = stepKeys[step];

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < lastStep) {
      setStep((s) => s + 1);
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const ageText = text(form.get("age"));
    const answers: Record<string, unknown> = {
      arrest_date: text(form.get("arrest_date")),
      in_custody: tri(form.get("in_custody")),
      bail_status: text(form.get("bail_status")),
      trial_concluded: tri(form.get("trial_concluded")),
      sex: text(form.get("sex")),
      age: ageText === null ? null : Number(ageText),
      sick_or_infirm: tri(form.get("sick_or_infirm")),
      has_lawyer: tri(form.get("has_lawyer")),
    };
    if (askFir) {
      answers.police_station = text(form.get("police_station"));
      answers.sections = splitSections(text(form.get("sections")));
    }

    // Answers come from the family. Unknown answers are saved as unknown.
    const sources = { ...row.fact_sources };
    for (const [key, value] of Object.entries(answers)) {
      if (value === null || (Array.isArray(value) && value.length === 0)) delete sources[key];
      else sources[key] = "family";
    }

    const { error: updateError } = await createClient()
      .from("cases")
      .update({ ...answers, fact_sources: sources, status: "confirmed" })
      .eq("id", row.id);
    if (updateError) {
      setError(`${updateError.message}`);
      setSaving(false);
      return;
    }
    router.push(`/case/${row.id}`);
    router.refresh();
  }

  const yesNo: [string, string][] = [
    ["yes", t("yes")],
    ["no", t("no")],
    ["", t("unknown")],
  ];

  /** Listen and Speak buttons for a question. */
  const tools = (keys: Key[], voice?: React.ComponentProps<typeof VoiceAnswer>) => (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Listen keys={keys} />
        {voice && canSpeak && <VoiceAnswer {...voice} />}
      </div>
    </div>
  );

  const triQuestion = (name: string, key: Key, value: boolean | null) => (
    <Card className="flex flex-col justify-between">
      <Choice
        name={name}
        label={t(key)}
        options={yesNo}
        defaultValue={triValue(value)}
        extra={tools([key], { caseId: row.id, name, kind: "tri", questionKey: key })}
      />
    </Card>
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 pb-16 sm:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-line/70 bg-white/85 p-1.5 shadow-apple backdrop-blur">
          {stepKeys.map((key, i) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStep(i);
                if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                i === step
                  ? "bg-brand text-white shadow-xs"
                  : i < step
                    ? "bg-brand-soft text-brand"
                    : "text-muted hover:bg-brand-soft/40"
              }`}
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[11px] font-bold">
                {i < step ? "✓" : i + 1}
              </span>
              <span>{t(key)}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Listen keys={["details.intro"]} />
          {canSpeak && <span className="text-xs text-muted">{t("voice.hint")}</span>}
        </div>
      </div>

      {askFir && (
        <div className={activeKey === "details.fromFir" ? "grid gap-4 md:grid-cols-2" : "hidden"}>
          <Card className="flex flex-col gap-2">
            <label htmlFor="police_station" className="text-[15px] font-semibold">{t("review.station")}</label>
            <input id="police_station" name="police_station" defaultValue={row.police_station ?? ""} className={inputClass} dir="auto" />
          </Card>
          <Card className="flex flex-col gap-2">
            <label htmlFor="sections" className="text-[15px] font-semibold">{t("review.sections")}</label>
            <input id="sections" name="sections" placeholder={t("details.sectionsPh")} className={inputClass} dir="auto" />
            <span className="text-xs text-muted">{t("details.sectionsHint")}</span>
          </Card>
        </div>
      )}

      <div className={activeKey === "details.arrest" ? "grid gap-4 md:grid-cols-2" : "hidden"}>
        <Card className="flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="arrest_date" className="text-[15px] font-semibold">{t("q.arrestDate")}</label>
            <p className="text-xs text-muted">{t("q.arrestDateHint")}</p>
            {tools(["q.arrestDate", "q.arrestDateHint"], { caseId: row.id, name: "arrest_date", kind: "date", questionKey: "q.arrestDate" })}
          </div>
          <input id="arrest_date" name="arrest_date" type="date" defaultValue={row.arrest_date ?? ""} className={inputClass} />
        </Card>
        {triQuestion("in_custody", "q.custody", row.in_custody)}
        <Card>
          <Choice
            name="bail_status"
            label={t("q.bail")}
            defaultValue={row.bail_status ?? ""}
            options={[
              ["none", t("bail.none")],
              ["granted_surety_unpaid", t("bail.granted")],
              ["released", t("bail.released")],
              ["", t("unknown")],
            ]}
            extra={tools(["q.bail", "bail.none", "bail.granted", "bail.released"], {
              caseId: row.id,
              name: "bail_status",
              kind: "choice",
              questionKey: "q.bail",
              options: [
                { value: "none", labelKey: "bail.none" },
                { value: "granted_surety_unpaid", labelKey: "bail.granted" },
                { value: "released", labelKey: "bail.released" },
              ],
            })}
          />
        </Card>
        {triQuestion("trial_concluded", "q.trial", row.trial_concluded)}
      </div>

      <div className={activeKey === "details.person" ? "grid gap-4 md:grid-cols-2" : "hidden"}>
        <Card>
          <Choice
            name="sex"
            label={t("q.sex")}
            defaultValue={row.sex ?? ""}
            options={[
              ["male", t("sex.male")],
              ["female", t("sex.female")],
              ["", t("unknown")],
            ]}
            extra={tools(["q.sex"], {
              caseId: row.id,
              name: "sex",
              kind: "choice",
              questionKey: "q.sex",
              options: [
                { value: "male", labelKey: "sex.male" },
                { value: "female", labelKey: "sex.female" },
              ],
            })}
          />
        </Card>
        <Card className="flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="age" className="text-[15px] font-semibold">{t("q.age")}</label>
            {tools(["q.age"], { caseId: row.id, name: "age", kind: "number", questionKey: "q.age" })}
          </div>
          <input id="age" name="age" type="number" min={0} max={120} defaultValue={row.age ?? ""} className={`${inputClass} max-w-36`} />
        </Card>
        {triQuestion("sick_or_infirm", "q.sick", row.sick_or_infirm)}
        {triQuestion("has_lawyer", "q.lawyer", row.has_lawyer)}
      </div>

      {error && <Notice tone="red">{error}</Notice>}

      <div className="flex items-center justify-between gap-3 pt-1">
        {step > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setStep((s) => s - 1);
              if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <span aria-hidden>{isRtl ? "→" : "←"}</span>
            <span>{t("tab.back")}</span>
          </Button>
        ) : (
          <span />
        )}

        {step < lastStep ? (
          <Button
            type="button"
            onClick={() => {
              setStep((s) => s + 1);
              if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <span>{t("tab.next")}</span>
            <span aria-hidden>{isRtl ? "←" : "→"}</span>
          </Button>
        ) : (
          <Button type="submit" disabled={saving}>
            {saving ? t("common.saving") : t("details.submit")}
          </Button>
        )}
      </div>
    </form>
  );
}
