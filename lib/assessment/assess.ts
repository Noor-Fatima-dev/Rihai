// Case assessment: decides a bail category and a priority from structured facts.
//
// Rules this code keeps:
// - Plain, deterministic code. No AI. Same facts in, same result out.
// - Unknown facts stay unknown. If a missing fact could change the result,
//   it is listed in `missing`; it is never filled in with a guess.
// - The result is guidance for a lawyer, not a decision. It never says the
//   person is guilty or will be released.
//
// Legal basis (to be confirmed by the reviewing lawyer):
// - CrPC s.496: bail is a right in bailable offences.
// - CrPC s.497(1): in non-bailable offences, bail is restricted where the
//   offence is punishable with death, life imprisonment or 10 years
//   ("prohibitory clause"), with a concession for women, persons under 16
//   and the sick or infirm.
// - CrPC s.497(1), third proviso: release on bail where detention passes
//   1 year (6 months for a woman), or 2 years (1 year for a woman) for an
//   offence punishable with death, unless an exception applies.

import { FIELD_LABEL } from "./labels.ts";
import { REFERENCES, type ReferenceId } from "./references.ts";
import { expandSections, lookupSection } from "./offences.ts";
import type {
  AppliedReference,
  Assessment,
  BailCategory,
  CaseFacts,
  MaxPunishment,
  OffenceInfo,
  PriorityLevel,
  RecognisedOffence,
  Reason,
} from "./types.ts";

type Tri = boolean | null;

const PROHIBITORY_YEARS = 10;

// ---------- dates ----------

/** Parse a strict "YYYY-MM-DD" date as UTC midnight. Returns null if invalid. */
export function parseDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(date.getUTCDate(), lastDay)));
}

const DAY_MS = 24 * 60 * 60 * 1000;
function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

// ---------- offence facts ----------

function isProhibitory(p: MaxPunishment): boolean {
  return p === "death" || p === "life" || p >= PROHIBITORY_YEARS;
}

/**
 * Combine per-offence facts into one tri-state value.
 * `any`: true if any known offence has the property; false only when every
 * offence is known and none has it; otherwise null.
 */
function anyOf(known: OffenceInfo[], unknownCount: number, test: (o: OffenceInfo) => boolean): Tri {
  if (known.some(test)) return true;
  if (unknownCount > 0 || known.length === 0) return null;
  return false;
}

/** The statutory-delay period in months for a given offence type and sex. */
function statutoryMonths(punishableWithDeath: boolean, female: boolean): number {
  if (punishableWithDeath) return female ? 12 : 24;
  return female ? 6 : 12;
}

// ---------- main ----------

/**
 * Assess one case.
 * @param asOf the date to assess at, "YYYY-MM-DD". Passed in (not read from
 *   the clock) so results are reproducible and testable.
 */
export function assessCase(facts: CaseFacts, asOf: string): Assessment {
  const today = parseDate(asOf);
  if (!today) throw new Error(`asOf must be a valid YYYY-MM-DD date, got "${asOf}"`);

  const reasons: Reason[] = [];
  const lawyerChecks: Reason[] = [];
  const missing = new Set<keyof CaseFacts>();

  // --- Is the case in scope? ---
  if (facts.trialConcluded === true) {
    return notApplicable({
      code: "TRIAL_CONCLUDED",
      text: "The trial has ended. This tool only assesses people awaiting trial.",
    });
  }
  if (facts.inCustody === false) {
    return notApplicable({
      code: "NOT_IN_CUSTODY",
      text: "The person is not in custody, so post-arrest bail does not apply.",
    });
  }
  if (facts.bailStatus === "released") {
    return notApplicable({
      code: "RELEASED",
      text: "The person has been released on bail.",
    });
  }
  if (facts.trialConcluded === null) missing.add("trialConcluded");
  if (facts.bailStatus === null) missing.add("bailStatus");
  if (facts.inCustody === null) missing.add("inCustody");

  // --- Offences ---
  const known: OffenceInfo[] = [];
  const unknownSections: string[] = [];
  for (const piece of facts.sections.flatMap(expandSections)) {
    const found = lookupSection(piece);
    if (found.kind === "offence") known.push(found.offence);
    else if (found.kind === "unknown") unknownSections.push(piece);
  }
  if (facts.sections.length === 0) missing.add("sections");
  if (unknownSections.length > 0) {
    lawyerChecks.push({
      code: "UNKNOWN_SECTIONS",
      text: `These sections are not in the offence catalogue and were not assessed: ${unknownSections.join(", ")}.`,
    });
  }
  if (known.length === 0 && facts.sections.length > 0 && unknownSections.length === 0) {
    // Only joint-liability sections (e.g. 34) were given.
    lawyerChecks.push({
      code: "NO_SUBSTANTIVE_OFFENCE",
      text: "Only joint-liability sections (such as 34) were given; the main offence section is missing.",
    });
  }
  const unreviewed = known.filter((o) => !o.reviewedByLawyer);
  if (unreviewed.length > 0) {
    lawyerChecks.push({
      code: "OFFENCE_DATA_UNREVIEWED",
      text: `Bailability and punishment for ${unreviewed.map((o) => o.section).join(", ")} come from seed data not yet checked by a lawyer.`,
    });
  }

  const u = unknownSections.length;
  const anyNonBailable = anyOf(known, u, (o) => !o.bailable);
  const anyProhibitory = anyOf(known, u, (o) => isProhibitory(o.maxPunishment));
  const anyDeath = anyOf(known, u, (o) => o.maxPunishment === "death");
  const allBailable: Tri = anyNonBailable === null ? null : !anyNonBailable;

  // --- Time in custody and statutory delay ---
  let daysInCustody: number | null = null;
  let arrest: Date | null = null;
  if (facts.arrestDate === null) {
    missing.add("arrestDate");
  } else {
    arrest = parseDate(facts.arrestDate);
    if (!arrest || arrest > today) {
      arrest = null;
      missing.add("arrestDate");
      lawyerChecks.push({
        code: "ARREST_DATE_INVALID",
        text: `The arrest date "${facts.arrestDate}" is not a valid past date.`,
      });
    } else {
      daysInCustody = daysBetween(arrest, today);
    }
  }

  // Work out whether the statutory limit is passed under every possible value
  // of the unknown facts. Only then is the answer certain.
  let statutoryExceeded: Tri = null;
  let statutoryLimitDays: number | null = null;
  if (arrest) {
    const deathOptions = anyDeath === null ? [true, false] : [anyDeath];
    const femaleOptions = facts.sex === null ? [true, false] : [facts.sex === "female"];
    const outcomes: boolean[] = [];
    const limits = new Set<number>();
    for (const d of deathOptions) {
      for (const f of femaleOptions) {
        const limitDate = addMonths(arrest, statutoryMonths(d, f));
        limits.add(daysBetween(arrest, limitDate));
        outcomes.push(today > limitDate);
      }
    }
    if (outcomes.every((x) => x)) statutoryExceeded = true;
    else if (outcomes.every((x) => !x)) statutoryExceeded = false;
    else {
      if (anyDeath === null) missing.add("sections");
      if (facts.sex === null) missing.add("sex");
    }
    if (limits.size === 1) statutoryLimitDays = [...limits][0];
  }

  // --- Category ---
  let category: BailCategory;

  if (facts.bailStatus === "granted_surety_unpaid") {
    category = "BAIL_GRANTED_SURETY_UNPAID";
    reasons.push({
      code: "SURETY_UNPAID",
      text: "A court has already granted bail, but the surety bond has not been arranged, so the person is still in custody.",
    });
    lawyerChecks.push({
      code: "CHECK_SURETY",
      text: "Help arrange the surety, or consider asking for the bail amount to be reduced (CrPC s.498).",
    });
  } else if (allBailable === true) {
    category = "BAILABLE";
    reasons.push({
      code: "ALL_BAILABLE",
      text: "All offences listed are bailable. Bail is a legal right in bailable offences (CrPC s.496).",
    });
  } else if (statutoryExceeded === true && facts.delayCausedByAccused !== true) {
    category = "STATUTORY_DELAY";
    reasons.push({
      code: "STATUTORY_LIMIT_PASSED",
      text: `The person has been in custody ${daysInCustody} days, longer than the statutory period for trial (CrPC s.497(1), third proviso).`,
    });
    if (facts.delayCausedByAccused === null) {
      missing.add("delayCausedByAccused");
      lawyerChecks.push({
        code: "CHECK_DELAY_CAUSE",
        text: "Confirm the trial delay was not caused by the accused or anyone acting for them.",
      });
    }
    lawyerChecks.push({
      code: "CHECK_STATUTORY_EXCEPTIONS",
      text: "Confirm no exception applies: previous conviction for an offence punishable with death or life imprisonment, a hardened, desperate or dangerous criminal, or a terrorism charge.",
    });
  } else if (anyNonBailable === true && anyProhibitory === false) {
    category = "NON_BAILABLE_ORDINARY";
    reasons.push({
      code: "OUTSIDE_PROHIBITORY_CLAUSE",
      text: "The offences are non-bailable but not punishable with death, life imprisonment or 10 years. Courts usually treat bail as the rule in such cases.",
    });
  } else if (anyProhibitory === true) {
    const grounds: string[] = [];
    if (facts.sex === "female") grounds.push("a woman");
    if (facts.age !== null && facts.age < 16) grounds.push("under 16");
    if (facts.sickOrInfirm === true) grounds.push("sick or infirm");

    if (grounds.length > 0) {
      category = "PROHIBITORY_CONCESSION";
      reasons.push({
        code: "PROHIBITORY_WITH_CONCESSION",
        text: `An offence falls in the prohibitory clause, but the person is ${grounds.join(", ")}. The court may still grant bail (CrPC s.497(1), first proviso).`,
      });
    } else {
      category = "PROHIBITORY";
      reasons.push({
        code: "PROHIBITORY_CLAUSE",
        text: "An offence is punishable with death, life imprisonment or 10 years. Bail is harder to get and depends on the evidence; a lawyer must assess grounds such as further inquiry (CrPC s.497(2)).",
      });
      // Any of these, if true, would move the case to PROHIBITORY_CONCESSION.
      if (facts.sex === null) missing.add("sex");
      if (facts.age === null) missing.add("age");
      if (facts.sickOrInfirm === null) missing.add("sickOrInfirm");
    }
  } else {
    category = "NEEDS_INFORMATION";
    if (unknownSections.length > 0) {
      // The family gave the sections; they are just not in our list yet. That is
      // for a lawyer to resolve, so the sections are not reported as missing.
      reasons.push({
        code: "UNRECOGNISED_SECTIONS",
        text: "Some offence sections are not in the offence list yet, so no bail category can be given until a lawyer assesses them.",
      });
    } else {
      reasons.push({
        code: "INSUFFICIENT_OFFENCE_DATA",
        text: "The offences could not be fully identified, so no bail category can be given yet.",
      });
      missing.add("sections");
    }
  }

  if (
    statutoryExceeded === true &&
    facts.delayCausedByAccused === true &&
    category !== "BAILABLE" &&
    category !== "BAIL_GRANTED_SURETY_UNPAID"
  ) {
    reasons.push({
      code: "DELAY_BY_ACCUSED",
      text: "Custody is past the statutory period, but the delay is recorded as caused by the accused, so the statutory ground was not used.",
    });
  }

  if (facts.age !== null && facts.age < 18) {
    lawyerChecks.push({
      code: "JUVENILE",
      text: "The person is under 18. Check the Juvenile Justice System Act 2018, which has its own bail rules.",
    });
  }

  const priority = scorePriority(facts, category, daysInCustody, missing);
  if (priority.understated.length > 0) {
    lawyerChecks.push({
      code: "PRIORITY_MAY_BE_LOW",
      text: `Priority may be understated because these are unknown: ${priority.understated.map((f) => FIELD_LABEL[f].replace(/\?$/, "")).join(", ")}.`,
    });
  }

  return {
    category,
    reasons,
    missing: [...missing],
    lawyerChecks,
    unknownSections,
    daysInCustody,
    statutoryLimitDays,
    priority: { level: priority.level, score: priority.score, reasons: priority.reasons },
    legalBasis: legalBasisFor(category, facts),
    offences: known.map(
      (o): RecognisedOffence => ({ section: o.section, title: o.title, bailable: o.bailable, maxPunishment: o.maxPunishment, reviewedByLawyer: o.reviewedByLawyer }),
    ),
  };
}

/**
 * The provisions behind a result, from the curated table only. This is the
 * "legal reference check": it lists exactly what the rules engine relied on so
 * a lawyer can verify each one, instead of trusting a description.
 */
export function legalBasisFor(category: BailCategory, facts: CaseFacts): AppliedReference[] {
  const ids: ReferenceId[] = [];
  switch (category) {
    case "BAIL_GRANTED_SURETY_UNPAID":
      ids.push("CRPC_498");
      break;
    case "BAILABLE":
      ids.push("CRPC_496");
      break;
    case "STATUTORY_DELAY":
      ids.push("CRPC_497_1_THIRD_PROVISO");
      break;
    case "NON_BAILABLE_ORDINARY":
      ids.push("CRPC_497_1");
      break;
    case "PROHIBITORY_CONCESSION":
      ids.push("CRPC_497_1", "CRPC_497_1_FIRST_PROVISO");
      break;
    case "PROHIBITORY":
      ids.push("CRPC_497_1", "CRPC_497_2");
      break;
    default:
      break; // needs information / not applicable: nothing was applied
  }
  if (category !== "NOT_APPLICABLE" && facts.age !== null && facts.age < 18) ids.push("JJSA_2018");
  return ids.map((id): AppliedReference => ({ ...REFERENCES[id] }));
}

function notApplicable(reason: Reason): Assessment {
  return {
    category: "NOT_APPLICABLE",
    reasons: [reason],
    missing: [],
    lawyerChecks: [],
    unknownSections: [],
    daysInCustody: null,
    statutoryLimitDays: null,
    priority: { level: "LOW", score: 0, reasons: [reason] },
    legalBasis: [],
    offences: [],
  };
}

// ---------- priority ----------

const CATEGORY_POINTS: Record<BailCategory, number> = {
  BAIL_GRANTED_SURETY_UNPAID: 60, // bail granted, held only for lack of money
  BAILABLE: 50, // held although bail is a right
  STATUTORY_DELAY: 40,
  NON_BAILABLE_ORDINARY: 20,
  PROHIBITORY_CONCESSION: 20,
  NEEDS_INFORMATION: 10, // someone needs to look at it
  PROHIBITORY: 5,
  NOT_APPLICABLE: 0,
};

const POINTS_PER_MONTH = 2;
const MAX_CUSTODY_POINTS = 30;

export function priorityLevel(score: number): PriorityLevel {
  if (score >= 70) return "URGENT";
  if (score >= 45) return "HIGH";
  if (score >= 20) return "MEDIUM";
  return "LOW";
}

/**
 * Additive, explainable score. Unknown facts add nothing, so they can only
 * understate priority; they are returned in `understated` so the dashboard
 * can show that the case is incomplete.
 */
function scorePriority(
  facts: CaseFacts,
  category: BailCategory,
  daysInCustody: number | null,
  missing: Set<keyof CaseFacts>,
) {
  const reasons: Reason[] = [];
  const understated: (keyof CaseFacts)[] = [];
  let score = 0;
  const add = (points: number, code: string, text: string) => {
    score += points;
    reasons.push({ code, text: `${text} (+${points})` });
  };

  add(CATEGORY_POINTS[category], `CATEGORY_${category}`, `Bail category ${category}`);

  if (daysInCustody !== null) {
    const months = Math.floor(daysInCustody / 30);
    const points = Math.min(months * POINTS_PER_MONTH, MAX_CUSTODY_POINTS);
    if (points > 0) add(points, "CUSTODY_TIME", `About ${months} months in custody`);
  } else understated.push("arrestDate");

  if (facts.hasLawyer === false) add(20, "NO_LAWYER", "Has no lawyer");
  else if (facts.hasLawyer === null) understated.push("hasLawyer");

  if (facts.age !== null) {
    if (facts.age < 18) add(20, "MINOR", "Under 18");
    else if (facts.age >= 65) add(10, "ELDERLY", "Aged 65 or over");
  } else understated.push("age");

  if (facts.sex === "female") add(10, "WOMAN", "Woman in custody");
  else if (facts.sex === null) understated.push("sex");

  if (facts.sickOrInfirm === true) add(15, "SICK", "Sick or infirm");
  else if (facts.sickOrInfirm === null) understated.push("sickOrInfirm");

  for (const field of understated) missing.add(field);

  return { score, level: priorityLevel(score), reasons, understated };
}

// ---------- ranking ----------

export interface RankedCase<T> {
  id: string;
  assessment: Assessment;
  data?: T;
}

/** Highest priority first; ties go to the longer custody, then id for stability. */
export function rankCases<T>(cases: RankedCase<T>[]): RankedCase<T>[] {
  return [...cases].sort(
    (a, b) =>
      b.assessment.priority.score - a.assessment.priority.score ||
      (b.assessment.daysInCustody ?? -1) - (a.assessment.daysInCustody ?? -1) ||
      a.id.localeCompare(b.id),
  );
}
