// Voice answers: what we ask the AI, and how its reply is checked.
//
// A family member speaks an answer to one question. The AI turns the audio
// into text and picks an answer from a FIXED set of allowed values. Code then
// validates that value. Anything outside the allowed set is rejected, so
// speech can never put free text, an impossible date or a made-up option into
// the case. The person always confirms what was understood before it is used.

import { parseDate } from "./assessment/assess.ts";

export type VoiceKind = "tri" | "choice" | "date" | "number";

export interface VoiceQuestion {
  kind: VoiceKind;
  /** The question in English, so the model knows what was asked. */
  question: string;
  /** For "choice": the allowed values. */
  options?: string[];
}

/** Answer tokens the model may use besides real values. */
export const DONT_KNOW = "dont_know";
export const UNCLEAR = "unclear";

export const VOICE_SCHEMA = {
  type: "OBJECT",
  properties: {
    transcript: { type: "STRING" },
    language: { type: "STRING" },
    answer: { type: "STRING" },
  },
  required: ["transcript", "answer"],
};

export function allowedAnswers(q: VoiceQuestion): string[] {
  switch (q.kind) {
    case "tri":
      return ["yes", "no", DONT_KNOW, UNCLEAR];
    case "choice":
      return [...(q.options ?? []), DONT_KNOW, UNCLEAR];
    case "date":
      return ["YYYY-MM-DD", DONT_KNOW, UNCLEAR];
    case "number":
      return ["a whole number", DONT_KNOW, UNCLEAR];
  }
}

export function buildVoicePrompt(q: VoiceQuestion, today: string): string {
  const rules: string[] = [
    "You are helping a family member of a person in custody in Pakistan answer one question aloud.",
    "The speaker may use Urdu, Punjabi or English.",
    "Transcribe exactly what was said, in the script of the language spoken (Urdu and Punjabi in Urdu script, English in English). Do not translate the transcript.",
    `The question was: "${q.question}"`,
    `Set 'answer' to exactly one of: ${allowedAnswers(q).map((a) => `"${a}"`).join(", ")}.`,
    `Use "${DONT_KNOW}" only if the speaker says they do not know or are not sure (for example معلوم نہیں, پتا نہیں, pata nahi, I don't know).`,
    `Use "${UNCLEAR}" if the audio is silent, unrelated to the question, too unclear, or could mean more than one answer. Never guess.`,
  ];
  if (q.kind === "tri") {
    rules.push('"yes" for ہاں, جی ہاں, جی, yes; "no" for نہیں, نا, no.');
  }
  if (q.kind === "date") {
    rules.push(
      `Today's date is ${today}.`,
      "Return a date only if the speaker clearly said the day, the month AND the year. Write it as YYYY-MM-DD, converting Urdu or Arabic digits to ASCII.",
      `If any part is missing, or the date is relative (for example "last month", "three months ago", "کل", "پچھلے مہینے"), answer "${UNCLEAR}". Do not work out dates.`,
    );
  }
  if (q.kind === "number") {
    rules.push("Return only digits, with Urdu or Arabic digits converted to ASCII. If the speaker gives a range or an approximation, answer " + `"${UNCLEAR}".`);
  }
  return rules.join(" ");
}

export interface VoiceReply {
  transcript: string;
  language: string;
  answer: string;
}

/** Parse the model's JSON. Throws if it is unusable. */
export function parseVoiceReply(text: string): VoiceReply {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The model did not return valid JSON.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Unexpected reply shape.");
  const d = data as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return { transcript: str(d.transcript, 500), language: str(d.language, 40), answer: str(d.answer, 60) };
}

export type Interpreted =
  | { ok: true; value: string }
  | { ok: false; reason: "unclear" | "bad_date" | "future" | "range" };

/**
 * Check the model's answer against the question. `value` is what goes into the
 * form: "" means "don't know", which the form stores as unknown (null).
 */
export function interpretAnswer(q: VoiceQuestion, raw: string, today: string): Interpreted {
  const answer = raw.trim().toLowerCase();
  if (answer === DONT_KNOW) return { ok: true, value: "" };
  if (answer === UNCLEAR || answer === "") return { ok: false, reason: "unclear" };

  switch (q.kind) {
    case "tri":
      return answer === "yes" || answer === "no" ? { ok: true, value: answer } : { ok: false, reason: "unclear" };
    case "choice":
      return (q.options ?? []).includes(answer) ? { ok: true, value: answer } : { ok: false, reason: "unclear" };
    case "date": {
      const date = parseDate(answer);
      if (!date) return { ok: false, reason: "bad_date" };
      const limit = parseDate(today);
      if (limit && date > limit) return { ok: false, reason: "future" };
      if (date.getUTCFullYear() < 1990) return { ok: false, reason: "bad_date" };
      return { ok: true, value: answer };
    }
    case "number": {
      if (!/^\d{1,3}$/.test(answer)) return { ok: false, reason: "unclear" };
      const n = Number(answer);
      return n >= 0 && n <= 120 ? { ok: true, value: String(n) } : { ok: false, reason: "range" };
    }
  }
}

// ---------- a second, plain-code check on the transcript ----------
//
// The AI picks an answer, but it can over-interpret: a speaker who says
// "released on bail" to "Is the person still in custody?" has not said yes or
// no, yet a model may answer one anyway. So for yes/no and choice questions we
// also require explicit words in the transcript, found by a fixed word list,
// and they must agree with the AI's answer. If they do not, the answer is
// treated as unclear and the person is asked again or taps.

/** Normalise Urdu/Punjabi/English text for word matching. */
export function normaliseSpeech(s: string): string {
  return ` ${s
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "") // diacritics
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ھ/g, "ہ")
    .replace(/[.,!?؟۔،"'«»()\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

const has = (text: string, word: string) => text.includes(` ${normaliseSpeech(word).trim()} `);
const hasAny = (text: string, words: string[]) => words.some((w) => has(text, w));

const DONT_KNOW_WORDS = [
  "پتا نہیں", "پتہ نہیں", "معلوم نہیں", "نہیں پتا", "نہیں پتہ", "نہیں معلوم", "پتہ نئیں", "نئیں پتہ", "پتا نئیں",
  "pata nahi", "pata nahin", "nahi pata", "don't know", "dont know", "do not know", "not sure",
];
const YES_WORDS = ["ہاں", "ہان", "جی", "آہو", "اہو", "ہانجی", "یس", "yes", "yeah", "yep", "haan", "han", "ji", "jee", "hanji"];
const NO_WORDS = ["نہیں", "نہی", "نئیں", "نئی", "no", "nope", "nahi", "nahin", "nai"];

/** What a yes/no transcript says, by word list alone. "none" if no explicit answer. */
export function yesNoVerdict(transcript: string): "yes" | "no" | "dont_know" | "none" {
  const text = normaliseSpeech(transcript);
  if (hasAny(text, DONT_KNOW_WORDS)) return "dont_know";
  if (hasAny(text, NO_WORDS)) return "no"; // "جی نہیں" is a no
  if (hasAny(text, YES_WORDS)) return "yes";
  return "none";
}

/** Words that identify each choice value. Checked in this order, first match wins. */
const CHOICE_WORDS: [value: string, words: string[]][] = [
  ["granted_surety_unpaid", ["ضمانتی", "مچلکے", "مچلکہ", "surety", "bond", "گارنٹر"]],
  ["released", ["رہا", "رہائی", "released", "release"]],
  ["none", ["منظور نہیں", "نہیں ہوئی", "نہیں ملی", "not granted", "no bail", "none", "نہیں"]],
  ["female", ["عورت", "خاتون", "لڑکی", "بیٹی", "female", "woman", "girl"]],
  ["male", ["مرد", "لڑکا", "بیٹا", "male", "man", "boy"]],
];

export function choiceVerdict(transcript: string, allowed: string[]): string | "none" {
  const text = normaliseSpeech(transcript);
  if (hasAny(text, DONT_KNOW_WORDS)) return "dont_know";
  for (const [value, words] of CHOICE_WORDS) {
    if (allowed.includes(value) && hasAny(text, words)) return value;
  }
  return "none";
}

/**
 * True if the transcript contains explicit words that agree with `value`
 * (the validated answer; "" means don't know). Dates and numbers are not
 * checked this way: the person confirms them on screen.
 */
export function transcriptAgrees(q: VoiceQuestion, value: string, transcript: string): boolean {
  if (q.kind === "tri") return yesNoVerdict(transcript) === (value === "" ? "dont_know" : value);
  if (q.kind === "choice") return choiceVerdict(transcript, q.options ?? []) === (value === "" ? "dont_know" : value);
  return true;
}

/** True for the kinds the route accepts. */
export function isVoiceKind(v: unknown): v is VoiceKind {
  return v === "tri" || v === "choice" || v === "date" || v === "number";
}
