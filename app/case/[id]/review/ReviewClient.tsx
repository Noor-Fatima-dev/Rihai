"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { expandSections } from "@/lib/assessment/offences.ts";
import { agreementCounts, display, type Agreement, type ExtractionResult, type ReadField } from "@/lib/extraction.ts";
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
  if (a === "agree") return <Badge tone="green">Both readings agree</Badge>;
  if (a === "disagree") return <Badge tone="amber">Readings differ</Badge>;
  return <Badge tone="neutral">Read once</Badge>;
}

function Row({ label, field, agreement, alt }: { label: string; field: ReadField; agreement: Agreement; alt?: string }) {
  return (
    <div>
      <dt className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {label} <AgreeBadge a={agreement} />
      </dt>
      <dd dir="auto" className="text-left">
        {field.found ? display(field) : <span className="text-stone-400">Not found on the FIR</span>}
        {alt && <span className="block text-sm text-amber-800">The other reading said: {alt}</span>}
      </dd>
    </div>
  );
}

export default function ReviewClient(props: Props) {
  const { caseId, documentId, factSources } = props;
  const router = useRouter();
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
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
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
      setError(`Could not save: ${updateError.message}`);
      setSaving(false);
      return;
    }
    router.push(`/case/${caseId}/details`);
    router.refresh();
  }

  if (reading) {
    return (
      <Card className="mt-6 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" aria-hidden />
        <p className="mt-4 text-lg font-semibold">Reading the FIR…</p>
        <p className="mt-1 text-muted">The AI reads it twice to catch mistakes. This usually takes 20 to 40 seconds. {seconds}s</p>
        <p className="mt-3 text-sm text-muted">Please keep this page open. Nothing is saved until you confirm.</p>
      </Card>
    );
  }

  if (!result) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Notice tone="red">{error}</Notice>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => { setError(null); setSeconds(0); read(); }}>Try again</Button>
          <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/details`)}>Skip, enter by hand</Button>
        </div>
      </div>
    );
  }

  const { fir, agreement, alternatives, trace } = result;
  const { agreed, total } = agreementCounts(result);
  const parsedSections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="mt-6 flex flex-col gap-5">
      <Notice tone="amber">
        The computer read this from the FIR photo and <strong>can make mistakes</strong>, especially with
        handwriting. Please check each item against the FIR. A lawyer will check it again.
      </Notice>

      {fir.allegationSummary && (
        <Card className="border-sky-200 bg-sky-50">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-900">What the FIR says, in one line</h2>
          <p className="mt-2 text-lg">{fir.allegationSummary}</p>
          <p className="mt-2 text-xs text-muted">
            Written by AI from the FIR. It can be wrong: the FIR is the source. It describes an allegation
            and does not say anyone is guilty. The AI is told to leave names out.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">What we read</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Row label="FIR number" field={fir.firNumber} agreement={agreement.firNumber} alt={alternatives.firNumber} />
          <Row label="FIR date" field={fir.firDate} agreement={agreement.firDate} alt={alternatives.firDate} />
          <Row label="District" field={fir.district} agreement={agreement.district} alt={alternatives.district} />
        </dl>
        <p className="mt-3 text-xs text-muted">
          {trace.passesSucceeded === trace.passesRequested
            ? `Read ${trace.passesSucceeded} times independently. ${agreed} of ${total} fields matched.`
            : "Only one reading finished, so nothing could be cross-checked."}
        </p>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">Confirm these two details</h2>
        <label className="flex flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2 font-medium">Police station <AgreeBadge a={agreement.policeStation} /></span>
          <input dir="auto" value={station} onChange={(e) => setStation(e.target.value)} className={inputClass} />
          {alternatives.policeStation && (
            <button type="button" className="self-start text-left text-sm text-amber-800 underline" onClick={() => setStation(alternatives.policeStation === "not found" ? "" : alternatives.policeStation!)}>
              The other reading said: <span dir="auto">{alternatives.policeStation}</span>. Use that instead.
            </button>
          )}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2 font-medium">Offence sections <AgreeBadge a={agreement.sections} /></span>
          <input dir="auto" value={sectionsText} onChange={(e) => setSectionsText(e.target.value)} className={inputClass} />
          {alternatives.sections && (
            <button type="button" className="self-start text-left text-sm text-amber-800 underline" onClick={() => setSectionsText(alternatives.sections === "not found" ? "" : alternatives.sections!)}>
              The other reading said: <span dir="auto">{alternatives.sections}</span>. Use that instead.
            </button>
          )}
          <span className="text-sm text-muted">Separate with commas. Write PPC if the FIR names it.</span>
        </label>
        {parsedSections.length > 0 && (
          <ul className="rounded-lg bg-stone-50 p-3 text-sm text-muted">
            {parsedSections.map((s) => {
              const read = expandSections(s);
              const understood = read.length > 0 && read.every((r) => r.startsWith("PPC "));
              return (
                <li key={s}>
                  <span dir="auto">{s}</span> →{" "}
                  {understood ? <strong className="text-foreground">{read.join(", ")}</strong> : <span className="text-amber-800">act not stated (a lawyer will check)</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <div className="flex flex-wrap gap-3">
        <Button onClick={confirm} disabled={saving}>{saving ? "Saving…" : "Confirm and continue"}</Button>
        <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/details`)}>Skip</Button>
      </div>
    </div>
  );
}
