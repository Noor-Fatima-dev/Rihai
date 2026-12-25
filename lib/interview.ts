// The gap-driven interview: which questions to ask a family, in what order, in
// batches of a few, and how an answer becomes a database value.
//
// The rules engine already says which facts are missing (assessment.missing).
// The interview asks only for those, a few at a time, and records "don't know"
// as a real answer so the same question is never asked forever.

import type { CaseFacts } from "./assessment/index.ts";
import type { Key } from "./i18n/strings.ts";
import type { VoiceKind } from "./voice.ts";

export type InterviewGroup = "arrest" | "person" | "legal";

export interface InterviewQuestion {
  /** The fact this answers (a key of CaseFacts). */
  id: keyof CaseFacts;
  /** The database column it is saved to. */
  column: string;
  kind: VoiceKind;
  labelKey: Key;
  hintKey?: Key;
  group: InterviewGroup;
  /** For "choice": the allowed values and their labels. */
  options?: { value: string; labelKey: Key }[];
}

/** Everything a family can be asked, in the order it is asked. */
export const INTERVIEW_QUESTIONS: InterviewQuestion[] = [
  { id: "arrestDate", column: "arrest_date", kind: "date", labelKey: "q.arrestDate", hintKey: "q.arrestDateHint", group: "arrest" },
  { id: "inCustody", column: "in_custody", kind: "tri", labelKey: "q.custody", group: "arrest" },
  {
    id: "bailStatus",
    column: "bail_status",
    kind: "choice",
    labelKey: "q.bail",
    group: "arrest",
    options: [
      { value: "none", labelKey: "bail.none" },
      { value: "granted_surety_unpaid", labelKey: "bail.granted" },
      { value: "released", labelKey: "bail.released" },
    ],
  },
  { id: "trialConcluded", column: "trial_concluded", kind: "tri", labelKey: "q.trial", group: "arrest" },
  {
    id: "sex",
    column: "sex",
    kind: "choice",
    labelKey: "q.sex",
    group: "person",
    options: [
      { value: "male", labelKey: "sex.male" },
      { value: "female", labelKey: "sex.female" },
    ],
  },
  { id: "age", column: "age", kind: "number", labelKey: "q.age", group: "person" },
  { id: "sickOrInfirm", column: "sick_or_infirm", kind: "tri", labelKey: "q.sick", group: "person" },
  { id: "hasLawyer", column: "has_lawyer", kind: "tri", labelKey: "q.lawyer", group: "legal" },
];

/** How many questions are shown at once. */
export const MAX_BATCH = 4;

/** What a family said about a fact they were asked. Stored in cases.fact_sources. */
export const SOURCE_FAMILY = "family";
export const SOURCE_UNKNOWN = "unknown";

/**
 * The questions still worth asking: facts the rules engine says are missing,
 * except those the family has already said they do not know.
 */
export function askableQuestions(missing: (keyof CaseFacts)[], sources: Record<string, string>): InterviewQuestion[] {
  const wanted = new Set(missing);
  return INTERVIEW_QUESTIONS.filter((q) => wanted.has(q.id) && sources[q.column] !== SOURCE_UNKNOWN);
}

/**
 * Split into screens of at most MAX_BATCH, in order. The order already keeps a
 * topic together, and filling each screen avoids leaving one lonely question.
 */
export function toBatches(questions: InterviewQuestion[]): InterviewQuestion[][] {
  const batches: InterviewQuestion[][] = [];
  for (let i = 0; i < questions.length; i += MAX_BATCH) batches.push(questions.slice(i, i + MAX_BATCH));
  return batches;
}

/** The value as it is stored: null means unknown. */
export type StoredValue = string | number | boolean | null;

/**
 * Turn a form answer into what the database stores.
 * `raw` is null when the question was not answered at all, and "" for an
 * explicit "don't know".
 */
export function toStoredValue(q: InterviewQuestion, raw: string | null): { answered: boolean; value: StoredValue } {
  if (raw === null) return { answered: false, value: null };
  if (raw === "") return { answered: true, value: null }; // "don't know"
  switch (q.kind) {
    case "tri":
      return raw === "yes" ? { answered: true, value: true } : raw === "no" ? { answered: true, value: false } : { answered: false, value: null };
    case "choice":
      return q.options?.some((o) => o.value === raw) ? { answered: true, value: raw } : { answered: false, value: null };
    case "number": {
      const n = Number(raw);
      return Number.isInteger(n) && n >= 0 && n <= 120 ? { answered: true, value: n } : { answered: false, value: null };
    }
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? { answered: true, value: raw } : { answered: false, value: null };
  }
}

/**
 * What to save after a screen of answers.
 * - A real answer is saved, marked as coming from the family.
 * - "Don't know" is saved as unknown and marked so it is not asked again.
 * - A question left blank is saved only if `final` (the follow-up has been
 *   given); until then it is simply asked again.
 */
export function planSave(
  questions: InterviewQuestion[],
  raw: Record<string, string | null>,
  sources: Record<string, string>,
  final: boolean,
): { updates: Record<string, StoredValue>; sources: Record<string, string>; unanswered: InterviewQuestion[] } {
  const updates: Record<string, StoredValue> = {};
  const next = { ...sources };
  const unanswered: InterviewQuestion[] = [];
  for (const q of questions) {
    const { answered, value } = toStoredValue(q, raw[q.id] ?? null);
    if (answered && value !== null) {
      updates[q.column] = value;
      next[q.column] = SOURCE_FAMILY;
    } else if (answered || final) {
      // explicit "don't know", or still blank after the follow-up
      updates[q.column] = null;
      next[q.column] = SOURCE_UNKNOWN;
    } else {
      unanswered.push(q);
    }
  }
  return { updates, sources: next, unanswered };
}
