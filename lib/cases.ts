import type { BailCategory, BailStatus, CaseFacts, Sex } from "./assessment/index.ts";

/** A row of the `cases` table (see supabase/migrations). */
export interface CaseRow {
  id: string;
  created_by: string;
  assigned_lawyer: string | null;
  person_name: string;
  police_station: string | null;
  sections: string[];
  arrest_date: string | null;
  in_custody: boolean | null;
  bail_status: BailStatus | null;
  trial_concluded: boolean | null;
  sex: Sex | null;
  age: number | null;
  sick_or_infirm: boolean | null;
  has_lawyer: boolean | null;
  delay_caused_by_accused: boolean | null;
  fact_sources: Record<string, string>;
  status: string;
  consent_at: string;
  consent_ai_at: string | null;
  created_at: string;
}

export function toCaseFacts(row: CaseRow): CaseFacts {
  return {
    sections: row.sections,
    arrestDate: row.arrest_date,
    inCustody: row.in_custody,
    trialConcluded: row.trial_concluded,
    sex: row.sex,
    age: row.age,
    sickOrInfirm: row.sick_or_infirm,
    hasLawyer: row.has_lawyer,
    delayCausedByAccused: row.delay_caused_by_accused,
    bailStatus: row.bail_status,
  };
}

/** Today's date in Pakistan as "YYYY-MM-DD" (the date courts and jails use). */
export function todayInPakistan(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(now);
}

export const CATEGORY_LABEL: Record<BailCategory, string> = {
  BAIL_GRANTED_SURETY_UNPAID: "Bail granted, surety not arranged",
  BAILABLE: "Bailable offence",
  STATUTORY_DELAY: "Held past the statutory time limit",
  NON_BAILABLE_ORDINARY: "Non-bailable, outside prohibitory clause",
  PROHIBITORY_CONCESSION: "Prohibitory clause, concession may apply",
  PROHIBITORY: "Prohibitory clause",
  NEEDS_INFORMATION: "Needs more information",
  NOT_APPLICABLE: "Not applicable",
};

export const FIELD_LABEL: Record<keyof CaseFacts, string> = {
  sections: "Offence sections",
  arrestDate: "Arrest date",
  inCustody: "Still in custody?",
  trialConcluded: "Has the trial ended?",
  sex: "Sex",
  age: "Age",
  sickOrInfirm: "Sick or infirm?",
  hasLawyer: "Has a lawyer?",
  delayCausedByAccused: "Was the delay caused by the accused?",
  bailStatus: "Bail status",
};
