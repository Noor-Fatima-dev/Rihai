"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { expandSections } from "@/lib/assessment/offences.ts";
import type { ExtractedFir, ReadField } from "@/lib/extraction.ts";

interface Props {
  caseId: string;
  documentId: string;
  initialExtracted: ExtractedFir | null;
  policeStation: string | null;
  sections: string[];
  factSources: Record<string, string>;
}

const input = "rounded border border-slate-300 px-3 py-2 w-full";

function Row({ label, field }: { label: string; field: ReadField }) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd dir="auto">
        {field.found ? (
          <>
            {field.textAsWritten || field.value}
            {field.value && field.textAsWritten && field.value !== field.textAsWritten && (
              <span className="text-slate-500"> ({field.value})</span>
            )}
          </>
        ) : (
          <span className="text-slate-400">Not found on the FIR</span>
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
    router.push(`/case/${caseId}`);
    router.refresh();
  }

  if (reading) {
    return (
      <div className="mt-8 rounded bg-slate-50 p-6 text-center">
        <p className="text-lg font-medium">Reading the FIR…</p>
        <p className="mt-1 text-slate-600">This usually takes 20 to 40 seconds. {seconds}s</p>
        <p className="mt-3 text-sm text-slate-500">
          Please keep this page open. Nothing is saved until you confirm.
        </p>
      </div>
    );
  }

  if (!extracted) {
    return (
      <div className="mt-8 flex flex-col gap-4">
        <p className="rounded bg-red-50 p-3 text-red-700">{error}</p>
        <div className="flex gap-3">
          <button
            className="rounded bg-emerald-700 px-4 py-2 text-white"
            onClick={() => {
              setError(null);
              setSeconds(0);
              read();
            }}
          >
            Try again
          </button>
          <button className="rounded border px-4 py-2" onClick={() => router.push(`/case/${caseId}`)}>
            Skip, enter by hand
          </button>
        </div>
      </div>
    );
  }

  const parsedSections = sectionsText.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className="mt-6 flex flex-col gap-6">
      <p className="rounded bg-amber-50 p-3 text-sm">
        The computer read this from the FIR photo and <strong>can make mistakes</strong>, especially
        with handwriting. Please check each item against the FIR. A lawyer will check it again.
      </p>

      <dl className="flex flex-col gap-3 rounded border p-4">
        <Row label="FIR number" field={extracted.firNumber} />
        <Row label="FIR date" field={extracted.firDate} />
        <Row label="District" field={extracted.district} />
        <Row label="Complainant" field={extracted.complainantName} />
        <div>
          <dt className="text-sm text-slate-500">Accused named on the FIR</dt>
          <dd dir="auto">
            {extracted.accusedNames.length > 0 ? (
              extracted.accusedNames.join(" · ")
            ) : (
              <span className="text-slate-400">Not found on the FIR</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-4">
        <h2 className="font-semibold">Confirm these two details</h2>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Police station</span>
          <input dir="auto" value={station} onChange={(e) => setStation(e.target.value)} className={input} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Offence sections</span>
          <input
            dir="auto"
            value={sectionsText}
            onChange={(e) => setSectionsText(e.target.value)}
            className={input}
          />
          <span className="text-sm text-slate-500">Separate with commas. Write PPC if the FIR names it.</span>
        </label>
        {parsedSections.length > 0 && (
          <ul className="text-sm text-slate-600">
            {parsedSections.map((s) => {
              const read = expandSections(s);
              const understood = read.length > 0 && read.every((r) => r.startsWith("PPC "));
              return (
                <li key={s}>
                  {s} →{" "}
                  {understood ? read.join(", ") : <span className="text-amber-700">act not stated (a lawyer will check)</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-red-700">{error}</p>}

      <div className="flex gap-3">
        <button
          onClick={confirm}
          disabled={saving}
          className="rounded bg-emerald-700 px-4 py-3 font-medium text-white disabled:opacity-50"
        >
          {saving ? "Saving…" : "Confirm"}
        </button>
        <button className="rounded border px-4 py-3" onClick={() => router.push(`/case/${caseId}`)}>
          Skip
        </button>
      </div>
    </div>
  );
}
