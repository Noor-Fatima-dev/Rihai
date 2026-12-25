"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { expandSections } from "@/lib/assessment/offences.ts";
import { agreementCounts, display, type Agreement, type ExtractionResult, type ReadField } from "@/lib/extraction.ts";
import { useT } from "@/app/components/I18n";
import Listen from "@/app/components/Listen";
import { Badge, Button, Card, Notice, inputClass } from "@/app/components/ui";

interface Props {
  caseId: string;
  documentId: string;
  initialResult: ExtractionResult | null;
  policeStation: string | null;
  sections: string[];
  factSources: Record<string, string>;
}

// Keep what the family already entered; otherwise start from what was read.
const startStation = (saved: string | null, r: ExtractionResult) => saved ?? display(r.fir.policeStation);
const startSections = (saved: string[], r: ExtractionResult) => (saved.length > 0 ? saved : r.fir.sections).join(", ");

function AgreeBadge({ a }: { a: Agreement }) {
  const t = useT();
  if (a === "agree") return <Badge tone="green">{t("agree.agree")}</Badge>;
  if (a === "disagree") return <Badge tone="amber">{t("agree.disagree")}</Badge>;
  return <Badge tone="neutral">{t("agree.single")}</Badge>;
}

function Row({ label, field, agreement, alt }: { label: string; field: ReadField; agreement: Agreement; alt?: string }) {
  const t = useT();
  return (
    <div>
      <dt className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {label} <AgreeBadge a={agreement} />
      </dt>
      <dd dir="auto" className="text-start">
        {field.found ? display(field) : <span className="text-stone-500">{t("review.notFound")}</span>}
        {alt && (
          <span className="block text-sm text-amber-800">
            {t("review.otherSaid")} <span dir="auto">{alt}</span>
          </span>
        )}
      </dd>
    </div>
  );
}

export default function ReviewClient(props: Props) {
  const { caseId, documentId, factSources } = props;
  const router = useRouter();
  const t = useT();
  const started = useRef(false);
  const [result, setResult] = useState<ExtractionResult | null>(props.initialResult);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [station, setStation] = useState(() => (props.initialResult ? startStation(props.policeStation, props.initialResult) : ""));
  const [sectionsText, setSectionsText] = useState(() => (props.initialResult ? startSections(props.sections, props.initialResult) : ""));
  const [saving, setSaving] = useState(false);

  function read() {
    fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.error ?? "Reading the FIR failed.");
          return;
        }
        const r = body.result as ExtractionResult;
        setResult(r);
        setStation(startStation(props.policeStation, r));
        setSectionsText(startSections(props.sections, r));
      })
      .catch(() => setError("Could not reach the server. Check your connection and try again."));
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!props.initialResult) read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reading = !result && !error;
  useEffect(() => {
    if (!reading) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [reading]);

  async function confirm() {
    if (!result) return;
    setSaving(true);
    setError(null);
    const sections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);

    // A value is marked as coming from the FIR only if the person left it as read.
    const sources = { ...factSources };
    if (station.trim()) sources.police_station = station.trim() === display(result.fir.policeStation) ? "fir" : "family";
    if (sections.length > 0) {
      sources.sections = JSON.stringify(sections) === JSON.stringify(result.fir.sections.map((s) => s.trim())) ? "fir" : "family";
    }

    const { error: updateError } = await createClient()
      .from("cases")
      .update({ police_station: station.trim() || null, sections, fact_sources: sources, status: "confirmed" })
      .eq("id", caseId);
    if (updateError) {
      setError(updateError.message);
      setSaving(false);
      return;
    }
    router.push(`/case/${caseId}/interview`);
    router.refresh();
  }

  if (reading) {
    return (
      <Card className="mt-6 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" aria-hidden />
        <p className="mt-4 text-lg font-semibold">{t("review.reading")}</p>
        <p className="mt-1 text-muted">
          {t("review.readingSub")} {seconds}s
        </p>
        <p className="mt-3 text-sm text-muted">{t("review.keepOpen")}</p>
      </Card>
    );
  }

  if (!result) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Notice tone="red">{error}</Notice>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => { setError(null); setSeconds(0); read(); }}>{t("review.retry")}</Button>
          <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/interview`)}>{t("review.manual")}</Button>
        </div>
      </div>
    );
  }

  const { fir, agreement, alternatives, trace } = result;
  const { agreed, total } = agreementCounts(result);
  const parsedSections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="mt-6 flex flex-col gap-5">
      <Notice tone="amber">{t("review.warn")}</Notice>
      <div>
        <Listen keys={["review.warn"]} />
      </div>

      {fir.allegationSummary && (
        <Card className="border-sky-200 bg-sky-50">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-900">{t("review.oneLine")}</h2>
          <p className="mt-2 text-lg" dir="ltr" lang="en">{fir.allegationSummary}</p>
          <p className="mt-2 text-xs text-muted">{t("review.oneLineNote")}</p>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">{t("review.read")}</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Row label={t("field.firNumber")} field={fir.firNumber} agreement={agreement.firNumber} alt={alternatives.firNumber} />
          <Row label={t("field.firDate")} field={fir.firDate} agreement={agreement.firDate} alt={alternatives.firDate} />
          <Row label={t("field.district")} field={fir.district} agreement={agreement.district} alt={alternatives.district} />
        </dl>
        <p className="mt-3 text-xs text-muted">
          {trace.passesSucceeded === trace.passesRequested
            ? t("review.matched", { n: trace.passesSucceeded, a: agreed, b: total })
            : t("review.onceOnly")}
        </p>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">{t("review.confirmTitle")}</h2>
        <label className="flex flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2 font-medium">{t("review.station")} <AgreeBadge a={agreement.policeStation} /></span>
          <input dir="auto" value={station} onChange={(e) => setStation(e.target.value)} className={inputClass} />
          {alternatives.policeStation && (
            <button type="button" className="self-start text-start text-sm text-amber-800 underline" onClick={() => setStation(alternatives.policeStation === "not found" ? "" : alternatives.policeStation!)}>
              {t("review.otherSaid")} <span dir="auto">{alternatives.policeStation}</span> {t("review.useThat")}
            </button>
          )}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2 font-medium">{t("review.sections")} <AgreeBadge a={agreement.sections} /></span>
          <input dir="auto" value={sectionsText} onChange={(e) => setSectionsText(e.target.value)} className={inputClass} />
          {alternatives.sections && (
            <button type="button" className="self-start text-start text-sm text-amber-800 underline" onClick={() => setSectionsText(alternatives.sections === "not found" ? "" : alternatives.sections!)}>
              {t("review.otherSaid")} <span dir="auto">{alternatives.sections}</span> {t("review.useThat")}
            </button>
          )}
          <span className="text-sm text-muted">{t("review.sectionsHint")}</span>
        </label>
        {parsedSections.length > 0 && (
          <ul className="rounded-lg bg-stone-50 p-3 text-sm text-muted">
            {parsedSections.map((s) => {
              const parsed = expandSections(s);
              const understood = parsed.length > 0 && parsed.every((r) => r.startsWith("PPC "));
              return (
                <li key={s}>
                  <span dir="auto">{s}</span> →{" "}
                  {understood ? <strong dir="ltr" className="text-foreground">{parsed.join(", ")}</strong> : <span className="text-amber-800">{t("review.actNotStated")}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <div className="flex flex-wrap gap-3">
        <Button onClick={confirm} disabled={saving}>{saving ? t("common.saving") : t("review.confirm")}</Button>
        <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/interview`)}>{t("review.skip")}</Button>
      </div>
    </div>
  );
}
