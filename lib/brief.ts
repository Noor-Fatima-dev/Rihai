// The case brief: a formal draft for the lawyer who takes the case.
//
// How it is made, and why it is safe to rely on as a DRAFT:
//   1. The facts come only from the case record (confirmed by the family, or
//      read from the FIR and confirmed). Each is tagged with its source.
//   2. The brief is assembled by CODE from a fixed template. Offences and legal
//      provisions come from the curated tables, never from an AI.
//   3. An AI writes ONE paragraph, the "statement of facts", from those facts
//      only. Code then checks it: no number that is not in the facts, no law
//      cited, no word that asserts guilt or predicts an outcome. If any check
//      fails, the paragraph is dropped and the template-only brief is used.
//   4. The brief is labelled a draft, is not for filing, and needs a lawyer's
//      approval (see the drafts table).

import type { Assessment } from "./assessment/index.ts";
import { CATEGORY_LABEL, type CaseRow } from "./cases.ts";
import { formatDate } from "./format.ts";

export type FactSource = "fir" | "family" | "lawyer" | "unknown" | "none";

export interface BriefFacts {
  personName: string;
  policeStation: string | null;
  sections: string[];
  offences: { section: string; title: string; bailable: boolean; maxPunishment: string; reviewed: boolean }[];
  unknownSections: string[];
  arrestDate: string | null;
  daysInCustody: number | null;
  inCustody: boolean | null;
  bailStatus: string | null;
  trialConcluded: boolean | null;
  sex: string | null;
  age: number | null;
  sickOrInfirm: boolean | null;
  hasLawyer: boolean | null;
  allegationSummary: string;
  category: string;
  reasons: string[];
  legalBasis: { citation: string; summary: string; reviewed: boolean }[];
  missing: string[];
  lawyerChecks: string[];
  /** Where each fact came from, by database column. */
  sources: Record<string, string>;
}

const BAIL_TEXT: Record<string, string> = {
  none: "no bail has been granted",
  granted_surety_unpaid: "bail has been granted but the surety has not been arranged",
  released: "released on bail",
};

export function buildBriefFacts(row: CaseRow, a: Assessment, allegationSummary: string, missingLabels: string[]): BriefFacts {
  return {
    personName: row.person_name,
    policeStation: row.police_station,
    sections: row.sections,
    offences: a.offences.map((o) => ({
      section: o.section,
      title: o.title,
      bailable: o.bailable,
      maxPunishment: String(o.maxPunishment),
      reviewed: o.reviewedByLawyer,
    })),
    unknownSections: a.unknownSections,
    arrestDate: row.arrest_date,
    daysInCustody: a.daysInCustody,
    inCustody: row.in_custody,
    bailStatus: row.bail_status,
    trialConcluded: row.trial_concluded,
    sex: row.sex,
    age: row.age,
    sickOrInfirm: row.sick_or_infirm,
    hasLawyer: row.has_lawyer,
    allegationSummary,
    category: CATEGORY_LABEL[a.category],
    reasons: a.reasons.map((r) => r.text),
    legalBasis: a.legalBasis.map((r) => ({ citation: r.citation, summary: r.summary, reviewed: r.reviewedByLawyer })),
    missing: missingLabels,
    lawyerChecks: a.lawyerChecks.map((c) => c.text),
    sources: row.fact_sources ?? {},
  };
}

// ---------- the AI paragraph, and the checks on it ----------

export const NARRATIVE_SCHEMA = {
  type: "OBJECT",
  properties: { narrative: { type: "STRING" } },
  required: ["narrative"],
};

/** The facts the AI may use, as plain lines. Nothing else is given to it. */
export function narrativeFacts(f: BriefFacts): string[] {
  const yn = (v: boolean | null, yes: string, no: string) => (v === null ? null : v ? yes : no);
  return [
    f.policeStation ? `Police station: ${f.policeStation}` : null,
    f.arrestDate ? `Date of arrest: ${f.arrestDate}` : null,
    f.daysInCustody !== null ? `Days in custody (to date): ${f.daysInCustody}` : null,
    yn(f.inCustody, "The person is in custody.", "The person is not in custody."),
    f.bailStatus ? `Bail: ${BAIL_TEXT[f.bailStatus] ?? f.bailStatus}` : null,
    f.sex ? `Sex: ${f.sex}` : null,
    f.age !== null ? `Age: ${f.age}` : null,
    yn(f.sickOrInfirm, "The person is reported to be sick or infirm.", "The person is not reported to be sick or infirm."),
    yn(f.hasLawyer, "The family reports the person has a lawyer.", "The family reports the person has no lawyer."),
    f.allegationSummary ? `Allegation in the FIR, as summarised (unverified): ${f.allegationSummary}` : null,
  ].filter((x): x is string => x !== null);
}

export function buildNarrativePrompt(f: BriefFacts): string {
  return [
    "You are drafting one paragraph for a lawyer's case brief in Pakistan. It is a DRAFT that a lawyer will review.",
    "Write ONE paragraph of at most 120 words in formal legal English, a 'statement of facts', using ONLY the facts listed below.",
    "Rules:",
    "- Do not add any fact, date, number, name, place or section that is not in the list. Write dates in words and digits exactly as given.",
    "- Refer to the individual as 'the person in custody'. Do not use any name.",
    "- Present the allegation only as an allegation, for example 'it is alleged in the FIR that ...'. Never state or imply that anyone is guilty.",
    "- Do not cite any law, section or case. Do not say what a court should or will decide, and do not say bail should or will be granted.",
    "- If a fact is not in the list, leave it out. Do not say it is unknown.",
    "Facts:",
    ...narrativeFacts(f).map((l) => `- ${l}`),
  ].join("\n");
}

const ASSERTIONS =
  /\b(guilty|guilt|convict\w*|culprit|criminal|innocent|will be (granted|released|acquitted)|should be (granted|released|acquitted)|must be (granted|released)|entitled to (bail|release)|is certain|undoubtedly)\b/i;
const LAW_WORDS = /\b(CrPC|PPC|Cr\.P\.C|P\.P\.C|section|sections|s\.\s?\d+|article|act\b|ordinance|constitution|precedent|v\.|versus)\b/i;

/** The digits a paragraph about these facts may legitimately contain. */
export function allowedNumbers(f: BriefFacts): Set<string> {
  const allowed = new Set<string>();
  const add = (n: number | string | null) => {
    if (n === null || n === undefined) return;
    allowed.add(String(Number(n)));
  };
  if (f.arrestDate) {
    const [y, m, d] = f.arrestDate.split("-");
    add(y);
    add(m);
    add(d);
  }
  add(f.daysInCustody);
  add(f.age);
  // numbers that appear inside the allegation summary the AI was given
  for (const n of f.allegationSummary.match(/\d+/g) ?? []) add(n);
  return allowed;
}

export type NarrativeCheck = { ok: true; text: string } | { ok: false; reason: string };

export function checkNarrative(raw: unknown, f: BriefFacts): NarrativeCheck {
  const text = typeof raw === "string" ? raw.trim().replace(/\s+\n/g, "\n") : "";
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > 900) return { ok: false, reason: "too long" };
  if (ASSERTIONS.test(text)) return { ok: false, reason: "asserts guilt or predicts an outcome" };
  if (LAW_WORDS.test(text)) return { ok: false, reason: "cites a law or section" };
  const allowed = allowedNumbers(f);
  for (const n of text.match(/\d+/g) ?? []) {
    if (!allowed.has(String(Number(n)))) return { ok: false, reason: `contains a number that is not in the facts (${n})` };
  }
  if (f.allegationSummary && !/alleg/i.test(text)) return { ok: false, reason: "describes the case without saying it is alleged" };
  if (f.personName && f.personName.split(/\s+/).filter((p) => p.length >= 3).some((p) => text.toLowerCase().includes(p.toLowerCase()))) {
    return { ok: false, reason: "contains the person's name" };
  }
  return { ok: true, text };
}

// ---------- the brief itself ----------

const SOURCE_TEXT: Record<string, string> = {
  fir: "read from the FIR and confirmed by the family",
  family: "stated by the family",
  lawyer: "stated by the lawyer",
  unknown: "the family does not know",
};

export function renderBrief(f: BriefFacts, narrative: string | null, generatedOn: string): string {
  const src = (column: string, present: boolean) => (present ? ` [${SOURCE_TEXT[f.sources[column]] ?? "source not recorded"}]` : "");
  const yn = (v: boolean | null) => (v === null ? "not stated" : v ? "yes" : "no");
  const line = (label: string, value: string | null, column: string) => `${label}: ${value ?? "not stated"}${src(column, value !== null)}`;

  const offences =
    f.offences.length === 0
      ? ["No offence section was recognised against the offence list."]
      : f.offences.map(
          (o) => `${o.section}, ${o.title}: ${o.bailable ? "bailable" : "non-bailable"}; maximum punishment ${o.maxPunishment}${o.reviewed ? "" : " (offence data not yet reviewed by a lawyer)"}`,
        );

  const parts: (string | null)[] = [
    "DRAFT FOR A LAWYER'S REVIEW. NOT FOR FILING.",
    "Prepared from the details confirmed on Rihai. It is not legal advice and does not decide guilt or predict any outcome. Every statement must be checked against the FIR and the family before it is relied on.",
    `Generated on ${formatDate(generatedOn)}.`,
    "",
    "1. PARTICULARS",
    `Person in custody: ${f.personName}`,
    line("Police station", f.policeStation, "police_station"),
    line("Sex", f.sex, "sex"),
    line("Age", f.age === null ? null : String(f.age), "age"),
    `Reported to be sick or infirm: ${yn(f.sickOrInfirm)}${src("sick_or_infirm", f.sickOrInfirm !== null)}`,
    `Represented by a lawyer at present: ${yn(f.hasLawyer)}${src("has_lawyer", f.hasLawyer !== null)}`,
    "",
    "2. OFFENCES ALLEGED",
    `As written on the FIR: ${f.sections.length ? f.sections.join(", ") : "not stated"}${src("sections", f.sections.length > 0)}`,
    ...offences,
    f.unknownSections.length ? `Not in the offence list, to be assessed by the lawyer: ${f.unknownSections.join(", ")}` : null,
    "",
    "3. STATEMENT OF FACTS",
    narrative ?? "(No narrative paragraph was produced. The particulars in this brief are the confirmed facts.)",
    f.allegationSummary ? `Summary of the allegation in the FIR (AI summary, unverified): ${f.allegationSummary}` : null,
    "",
    "4. CUSTODY",
    line("Date of arrest", f.arrestDate ? formatDate(f.arrestDate) : null, "arrest_date"),
    f.daysInCustody !== null ? `Time in custody to date: ${f.daysInCustody} days` : null,
    `Currently in custody: ${yn(f.inCustody)}${src("in_custody", f.inCustody !== null)}`,
    `Bail: ${f.bailStatus ? (BAIL_TEXT[f.bailStatus] ?? f.bailStatus) : "not stated"}${src("bail_status", f.bailStatus !== null)}`,
    `Trial concluded: ${yn(f.trialConcluded)}${src("trial_concluded", f.trialConcluded !== null)}`,
    "",
    "5. POSITION ON BAIL (worked out by fixed rules, for the lawyer to verify)",
    f.category,
    ...f.reasons.map((r) => `- ${r}`),
    "",
    "6. PROVISIONS RELIED ON (from the curated reference table; not yet reviewed by a lawyer)",
    ...(f.legalBasis.length ? f.legalBasis.map((r) => `- ${r.citation}: ${r.summary}${r.reviewed ? "" : " [not yet reviewed]"}`) : ["- None were applied."]),
    "",
    "7. TO VERIFY BEFORE RELYING ON THIS BRIEF",
    ...(f.lawyerChecks.length ? f.lawyerChecks.map((c) => `- ${c}`) : ["- No specific checks were raised."]),
    ...(f.missing.length ? [`- Still unknown: ${f.missing.join(", ")}.`] : []),
  ];
  return parts.filter((p): p is string => p !== null).join("\n");
}
