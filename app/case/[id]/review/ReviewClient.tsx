"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { expandSections } from "@/lib/assessment/offences.ts";
import type { ExtractedFir, ReadField } from "@/lib/extraction.ts";
import { Button, Card, Notice, inputClass } from "@/app/components/ui";

interface Props {
  caseId: string;
  documentId: string;
  initialExtracted: ExtractedFir | null;
  policeStation: string | null;
  sections: string[];
  factSources: Record<string, string>;
}

function Row({ label, field }: { label: string; field: ReadField }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd dir="auto">
        {field.found ? (
          <>
            {field.textAsWritten || field.value}
            {field.value && field.textAsWritten && field.value !== field.textAsWritten && (
              <span className="text-muted"> ({field.value})</span>
            )}
          </>
        ) : (
          <span className="text-stone-400">Not found on the FIR</span>
        )}
      </dd>
    </div>
  );
}

// Keep what the family already entered; otherwise start from what was read.
const startStation = (saved: string | null, e: ExtractedFir) =>
  saved ?? (e.policeStation.textAsWritten || e.policeStation.value);
const startSections = (saved: string[], e: ExtractedFir) =>
  (saved.length > 0 ? saved : e.sections).join(", ");

export default function ReviewClient(props: Props) {
  const { caseId, documentId, factSources } = props;
  const router = useRouter();
  const started = useRef(false);
  const [extracted, setExtracted] = useState<ExtractedFir | null>(props.initialExtracted);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [station, setStation] = useState(() =>
    props.initialExtracted ? startStation(props.policeStation, props.initialExtracted) : "",
  );
  const [sectionsText, setSectionsText] = useState(() =>
    props.initialExtracted ? startSections(props.sections, props.initialExtracted) : "",
  );
  const [saving, setSaving] = useState(false);

  function prefill(e: ExtractedFir) {
    setStation(startStation(props.policeStation, e));
    setSectionsText(startSections(props.sections, e));
  }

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
        setExtracted(body.extracted);
        prefill(body.extracted);
      })
      .catch(() => setError("Could not reach the server. Check your connection and try again."));
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!props.initialExtracted) read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reading = !extracted && !error;
  useEffect(() => {
    if (!reading) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [reading]);

  async function confirm() {
    if (!extracted) return;
    setSaving(true);
    setError(null);
    const sections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);
    const readSections = extracted.sections.map((s) => s.trim());
    const readStation = extracted.policeStation.textAsWritten || extracted.policeStation.value;

    // A value is marked as coming from the FIR only if the person left it as read.
    const sources = { ...factSources };
    if (station.trim()) sources.police_station = station.trim() === readStation ? "fir" : "family";
    if (sections.length > 0) {
      sources.sections = JSON.stringify(sections) === JSON.stringify(readSections) ? "fir" : "family";
    }

    const { error: updateError } = await createClient()
      .from("cases")
      .update({
        police_station: station.trim() || null,
        sections,
        fact_sources: sources,
        status: "confirmed",
      })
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
        <p className="mt-1 text-muted">This usually takes 20 to 40 seconds. {seconds}s</p>
        <p className="mt-3 text-sm text-muted">Please keep this page open. Nothing is saved until you confirm.</p>
      </Card>
    );
  }

  if (!extracted) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Notice tone="red">{error}</Notice>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setError(null);
              setSeconds(0);
              read();
            }}
          >
            Try again
          </Button>
          <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/details`)}>
            Skip, enter by hand
          </Button>
        </div>
      </div>
    );
  }

  const parsedSections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="mt-6 flex flex-col gap-5">
      <Notice tone="amber">
        The computer read this from the FIR photo and <strong>can make mistakes</strong>, especially
        with handwriting. Please check each item against the FIR. A lawyer will check it again.
      </Notice>

      <Card>
        <h2 className="mb-3 font-semibold">What we read</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Row label="FIR number" field={extracted.firNumber} />
          <Row label="FIR date" field={extracted.firDate} />
          <Row label="District" field={extracted.district} />
          <Row label="Complainant" field={extracted.complainantName} />
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted">Accused named on the FIR</dt>
            <dd dir="auto">
              {extracted.accusedNames.length > 0 ? (
                extracted.accusedNames.join(" · ")
              ) : (
                <span className="text-stone-400">Not found on the FIR</span>
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="font-semibold">Confirm these two details</h2>
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">Police station</span>
          <input dir="auto" value={station} onChange={(e) => setStation(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">Offence sections</span>
          <input dir="auto" value={sectionsText} onChange={(e) => setSectionsText(e.target.value)} className={inputClass} />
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
                  {understood ? (
                    <strong className="text-foreground">{read.join(", ")}</strong>
                  ) : (
                    <span className="text-amber-800">act not stated (a lawyer will check)</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <div className="flex flex-wrap gap-3">
        <Button onClick={confirm} disabled={saving}>
          {saving ? "Saving…" : "Confirm and continue"}
        </Button>
        <Button variant="secondary" onClick={() => router.push(`/case/${caseId}/details`)}>
          Skip
        </Button>
      </div>
    </div>
  );
}
