// Types for the case assessment engine.
//
// Every fact is either known or explicitly `null` (unknown). The engine never
// fills in an unknown value; it reports which facts it needs instead.

/** Maximum punishment for an offence: "death", "life" (imprisonment), or years. */
export type MaxPunishment = "death" | "life" | number;

export interface OffenceInfo {
  /** e.g. "PPC 302" */
  section: string;
  title: string;
  bailable: boolean;
  maxPunishment: MaxPunishment;
  /** false until a lawyer has checked this entry against the statute. */
  reviewedByLawyer: boolean;
}

export type Sex = "male" | "female";

export type BailStatus = "none" | "granted_surety_unpaid" | "released";

export interface CaseFacts {
  /** Sections as written in the FIR, e.g. ["PPC 302", "PPC 34"]. */
  sections: string[];
  /** Date of arrest, "YYYY-MM-DD". */
  arrestDate: string | null;
  /** Is the person still in custody? */
  inCustody: boolean | null;
  /** Has the trial ended (verdict given)? Assessment is for under-trial prisoners only. */
  trialConcluded: boolean | null;
  sex: Sex | null;
  /** Age in years at the date of assessment. */
  age: number | null;
  /** Seriously sick or infirm, as stated by a doctor or the family. */
  sickOrInfirm: boolean | null;
  /** Does the person already have a lawyer? */
  hasLawyer: boolean | null;
  /**
   * Was the trial delay caused by the accused or someone acting for them?
   * Relevant to the statutory-delay ground. Usually only a lawyer can tell.
   */
  delayCausedByAccused: boolean | null;
  /** "granted_surety_unpaid": a court granted bail but the surety bond is not arranged. */
  bailStatus: BailStatus | null;
}

export type BailCategory =
  /** Bail already granted; still held only because the surety is not arranged. */
  | "BAIL_GRANTED_SURETY_UNPAID"
  /** All offences bailable: bail is a right (CrPC s.496). */
  | "BAILABLE"
  /** Detention exceeds the statutory limit (CrPC s.497(1), third proviso). */
  | "STATUTORY_DELAY"
  /** Non-bailable but outside the prohibitory clause: bail is usually the rule. */
  | "NON_BAILABLE_ORDINARY"
  /** Prohibitory clause applies but a concession for women, under-16s or the sick may apply. */
  | "PROHIBITORY_CONCESSION"
  /** Prohibitory clause applies: bail is harder to get. */
  | "PROHIBITORY"
  /** Not enough verified facts to say anything. */
  | "NEEDS_INFORMATION"
  /** The case is outside what this tool handles (e.g. trial over, not in custody). */
  | "NOT_APPLICABLE";

export type PriorityLevel = "URGENT" | "HIGH" | "MEDIUM" | "LOW";

/** A machine-readable reason, so the Urdu explanation step can translate by code. */
export interface Reason {
  code: string;
  text: string;
}

/** A provision the rules engine applied, taken from the curated table in references.ts. */
export interface AppliedReference {
  id: string;
  citation: string;
  summary: string;
  reviewedByLawyer: boolean;
}

/** An offence the engine recognised, with what the catalogue says about it. */
export interface RecognisedOffence {
  section: string;
  title: string;
  bailable: boolean;
  maxPunishment: MaxPunishment;
  reviewedByLawyer: boolean;
}

export interface Assessment {
  category: BailCategory;
  /** Why this category was chosen. */
  reasons: Reason[];
  /** Facts that are missing and would change or confirm the result. */
  missing: (keyof CaseFacts)[];
  /** Things the reviewing lawyer must check before relying on this result. */
  lawyerChecks: Reason[];
  /** Offence sections not found in the catalogue. */
  unknownSections: string[];
  daysInCustody: number | null;
  /** Statutory-delay limit in days that applies, if it could be worked out. */
  statutoryLimitDays: number | null;
  priority: { level: PriorityLevel; score: number; reasons: Reason[] };
  /** The legal provisions applied to reach the category, for the lawyer to verify. */
  legalBasis: AppliedReference[];
  /** The offences that were recognised and assessed. */
  offences: RecognisedOffence[];
}
