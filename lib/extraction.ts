// FIR extraction pipeline (pure logic: no network, fully tested).
//
//   1. The AI reads the FIR twice, independently (done in the API route).
//   2. Each reading is parsed strictly (parseReading).
//   3. Code compares the two readings field by field (mergeReadings).
//      Fields where they disagree are flagged; the person sees both.
//   4. The one-line allegation summary must pass checkSummary, or it is dropped.
//   5. A person confirms before anything reaches the case.
//
// The AI output is only ever a suggestion. The assessment never reads it.
// Data minimisation: we ask the AI only for what the product uses. It is
// never asked for names of the accused, the complainant or witnesses.

import { toAsciiDigits } from "./assessment/offences.ts";

export const PROMPT_VERSION = "fir-v2";

export interface ReadField {
  found: boolean;
  /** Normalised value (Urdu digits as ASCII). Empty when not found. */
  value: string;
  /** Exactly as written on the FIR. */
  textAsWritten: string;
}

export interface FirReading {
  firNumber: ReadField;
  firDate: ReadField;
  policeStation: ReadField;
  district: ReadField;
  /** Sections exactly as written, e.g. "337H2", "298-C PPC". */
  sections: string[];
  /** One neutral sentence about what the FIR alleges. Empty if none passed the checks. */
  allegationSummary: string;
}

export type FieldKey = "firNumber" | "firDate" | "policeStation" | "district" | "sections";
export const FIELD_KEYS: FieldKey[] = ["firNumber", "firDate", "policeStation", "district", "sections"];
export type Agreement = "agree" | "disagree" | "single";

export interface Trace {
  model: string;
  promptVersion: string;
  passesRequested: number;
  passesSucceeded: number;
  durationMs: number;
  /** Why the summary was dropped, if it was. */
  summaryRejected?: string;
  /** Why a reading failed, if one did. */
  passErrors?: string[];
}

/** What is stored in documents.extracted. */
export interface ExtractionResult {
  version: 2;
  fir: FirReading;
  agreement: Record<FieldKey, Agreement>;
  /** For fields where the readings disagreed: what the other reading said. */
  alternatives: Partial<Record<FieldKey, string>>;
  trace: Trace;
}

// ---------- prompt and schema ----------

export const EXTRACTION_PROMPT =
  "This is a Pakistani police First Information Report (FIR), possibly a low-quality scan of Urdu text. " +
  "Extract the fields into JSON. Rules: copy only what is actually written; never infer or guess; " +
  "if a field is not visible or not legible set found=false and leave value empty. " +
  "'text_as_written' is the exact text as it appears. " +
  "'fir_number' is the FIR number of this report, not a printed form or serial number. " +
  "'fir_date' is the date the FIR was registered, not a later date near a signature. " +
  "'sections' lists offence sections exactly as written (for example '337H2' or '302/34 PPC'), with the Act only if it is written. " +
  "Write Urdu digits as ASCII digits in 'value'. " +
  "'allegation_summary' is ONE sentence in plain English, at most 40 words, beginning with 'The FIR alleges'. " +
  "Say only what the report says happened, in neutral words such as 'alleges' or 'reports'. " +
  "Do not include any person's name, address, phone number or ID number: say 'the complainant' and 'the accused'. " +
  "Never say or suggest that anyone is guilty. If the story is not legible, leave it empty. " +
  "Do not extract any names.";

const field = {
  type: "OBJECT",
  properties: {
    found: { type: "BOOLEAN" },
    value: { type: "STRING" },
    text_as_written: { type: "STRING" },
  },
  required: ["found"],
};

export const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    fir_number: field,
    fir_date: field,
    police_station: field,
    district: field,
    sections: { type: "ARRAY", items: { type: "STRING" } },
    allegation_summary: { type: "STRING" },
  },
  required: ["fir_number", "fir_date", "police_station", "sections"],
};

// ---------- parsing ----------

const MAX_TEXT = 200;
const MAX_ITEMS = 20;

const clip = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, MAX_TEXT) : "");

function readField(raw: unknown): ReadField {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const value = clip(r.value);
  const textAsWritten = clip(r.text_as_written);
  // Only "found" when the model said so AND gave something to show.
  const found = r.found === true && (value !== "" || textAsWritten !== "");
  return found ? { found, value, textAsWritten } : { found: false, value: "", textAsWritten: "" };
}

function list(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(clip).filter(Boolean).slice(0, MAX_ITEMS);
}

const ACT_ONLY = /^(p\.?\s?p\.?\s?c\.?|ت\s*\.?\s*پ|تعزیرات\s*پاکستان)$/i;
const ACT_WORD = /p\.?\s?p\.?\s?c|ت\s*\.?\s*پ|تعزیرات/i;

/**
 * The model sometimes returns the Act as its own list item (["285", "298-C", "PPC"]).
 * When it does, the FIR names the Act once for the whole list, so attach it to
 * each section that does not already carry one. If no Act item is present,
 * nothing is added: we never assume the Act.
 */
export function attachStandaloneAct(items: string[]): string[] {
  const acts = items.filter((i) => ACT_ONLY.test(i.trim()));
  const sections = items.filter((i) => !ACT_ONLY.test(i.trim()));
  if (acts.length === 0 || sections.length === 0) return items;
  return sections.map((s) => (ACT_WORD.test(s) ? s : `${s} ${acts[0].trim()}`));
}

const GUILT_LANGUAGE =
  /\b(guilty|convicted|culprits?|criminals?|murderers?|thieves|thief|committed the (crime|offen[cs]e|murder|theft)|is responsible for)\b/i;

/**
 * Accept the AI's one-line summary only if it follows the rules we gave it.
 * `personName` is the one name we know; it must not appear in the summary.
 */
export function checkSummary(raw: unknown, personName?: string): { ok: true; text: string } | { ok: false; reason: string } {
  const text = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > 300) return { ok: false, reason: "too long" };
  if (!/^the fir (alleges|reports)\b/i.test(text)) return { ok: false, reason: "does not start with 'The FIR alleges'" };
  if (GUILT_LANGUAGE.test(text)) return { ok: false, reason: "contains language that asserts guilt" };
  if (/\d{10,}/.test(toAsciiDigits(text).replace(/[\s-]/g, ""))) return { ok: false, reason: "contains a long number (phone or ID)" };
  const nameParts = (personName ?? "").toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
  const lower = text.toLowerCase();
  if (nameParts.some((p) => lower.includes(p))) return { ok: false, reason: "contains the person's name" };
  return { ok: true, text };
}

/** Parse model text into a FirReading. Throws if it is not usable JSON. */
export function parseReading(text: string, personName?: string): { reading: FirReading; summaryRejected?: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The model did not return valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("The model returned an unexpected shape.");
  }
  const d = data as Record<string, unknown>;
  const summary = checkSummary(d.allegation_summary, personName);
  return {
    reading: {
      firNumber: readField(d.fir_number),
      firDate: readField(d.fir_date),
      policeStation: readField(d.police_station),
      district: readField(d.district),
      sections: attachStandaloneAct(list(d.sections)),
      allegationSummary: summary.ok ? summary.text : "",
    },
    summaryRejected: !summary.ok && summary.reason !== "empty" ? summary.reason : undefined,
  };
}

// ---------- agreement between two readings ----------

/** Compare-friendly form: ASCII digits, lower case, no spaces or punctuation, no "PPC". */
const norm = (s: string) =>
  toAsciiDigits(s).toLowerCase().replace(/ppc|ت\s*پ/g, "").replace(/[\s\-_.,/()]+/g, "");

/** How a field is shown to a person. */
export function display(f: ReadField): string {
  return f.found ? f.textAsWritten || f.value : "";
}

function sameField(a: ReadField, b: ReadField): boolean {
  if (a.found !== b.found) return false;
  if (!a.found) return true;
  return norm(display(a)) === norm(display(b)) || norm(a.value) === norm(b.value);
}

function sameSections(a: string[], b: string[]): boolean {
  const key = (l: string[]) => l.map(norm).filter(Boolean).sort().join("|");
  return key(a) === key(b);
}

/**
 * Combine two independent readings. The first is kept unless it found nothing
 * where the second did. Any difference is flagged, never silently resolved.
 * With only one reading, every field is marked "single" (unchecked).
 */
export function mergeReadings(
  a: FirReading,
  b: FirReading | null,
): Pick<ExtractionResult, "fir" | "agreement" | "alternatives"> {
  const agreement = {} as Record<FieldKey, Agreement>;
  const alternatives: Partial<Record<FieldKey, string>> = {};
  if (!b) {
    for (const k of FIELD_KEYS) agreement[k] = "single";
    return { fir: a, agreement, alternatives };
  }

  const fir: FirReading = { ...a };
  for (const k of ["firNumber", "firDate", "policeStation", "district"] as const) {
    if (sameField(a[k], b[k])) {
      agreement[k] = "agree";
    } else {
      agreement[k] = "disagree";
      const main = a[k].found || !b[k].found ? a[k] : b[k];
      const other = main === a[k] ? b[k] : a[k];
      fir[k] = main;
      alternatives[k] = display(other) || "not found";
    }
  }
  if (sameSections(a.sections, b.sections)) {
    agreement.sections = "agree";
  } else {
    agreement.sections = "disagree";
    const main = a.sections.length > 0 || b.sections.length === 0 ? a.sections : b.sections;
    fir.sections = main;
    alternatives.sections = (main === a.sections ? b.sections : a.sections).join(", ") || "not found";
  }
  fir.allegationSummary = a.allegationSummary || b.allegationSummary;
  return { fir, agreement, alternatives };
}

/** Number of fields on which both readings agreed, out of those compared. */
export function agreementCounts(r: ExtractionResult): { agreed: number; total: number } {
  const compared = FIELD_KEYS.filter((k) => r.agreement[k] !== "single");
  return { agreed: compared.filter((k) => r.agreement[k] === "agree").length, total: compared.length };
}

/** True for results written by this version of the pipeline. */
export function isExtractionResult(v: unknown): v is ExtractionResult {
  return !!v && typeof v === "object" && (v as { version?: unknown }).version === 2;
}
