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
  tracking_code: string;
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

/**
 * Plain-language meaning of each category for the family. Deliberately
 * cautious: it says what the law may allow, never that release will happen.
 */
export const FAMILY_EXPLANATION: Record<BailCategory, string> = {
  BAIL_GRANTED_SURETY_UNPAID:
    "A court has already granted bail. The person is still in custody because the surety (the guarantee required by the court) has not been arranged. A lawyer can help with this.",
  BAILABLE:
    "The offences on the FIR are ones where the law normally treats bail as a right. A lawyer can apply for bail and must check the details first.",
  STATUTORY_DELAY:
    "The person has been in custody longer than the time the law sets for a trial to be completed. This can be a ground to ask the court for bail. A lawyer must check whether it applies.",
  NON_BAILABLE_ORDINARY:
    "These offences are not automatically bailable, but courts often consider bail for them. A lawyer can apply and argue the case.",
  PROHIBITORY_CONCESSION:
    "These are serious offences. The law allows courts to look more favourably at bail for women, children under 16 and people who are seriously ill. A lawyer must assess this.",
  PROHIBITORY:
    "These are serious offences. Getting bail is harder and depends on the evidence. A lawyer is needed to look at the case.",
  NEEDS_INFORMATION:
    "We do not yet have enough confirmed information to say anything about bail. Adding the missing details below will help the lawyer.",
  NOT_APPLICABLE: "This tool only helps people who are in custody and awaiting trial.",
};

/** Where each case status sits in the family's progress bar. */
export const STATUS_STAGE: Record<string, number> = {
  uploaded: 0,
  confirmed: 1,
  needs_review: 1,
  lawyer_assigned: 2,
  action_filed: 3,
  closed: 3,
};

export const STATUS_LABEL: Record<string, string> = {
  uploaded: "Submitted",
  confirmed: "Details confirmed",
  needs_review: "Needs review",
  lawyer_assigned: "Lawyer assigned",
  action_filed: "Action filed",
  closed: "Closed",
};

export const ACTIVITY_LABEL: Record<string, string> = {
  case_created: "Case submitted",
  lawyer_assigned: "A lawyer took the case",
  "status:confirmed": "Details confirmed",
  "status:needs_review": "Marked as needing review",
  "status:lawyer_assigned": "Lawyer assigned",
  "status:action_filed": "Action filed in court",
  "status:closed": "Case closed",
  case_reopened: "Case opened on another device",
};

export const SOURCE_LABEL: Record<string, string> = { fir: "FIR", family: "Family", lawyer: "Lawyer" };

export interface ContactRow {
  case_id: string;
  contact_name: string;
  relationship: string | null;
  phone: string;
  preferred_channel: "call" | "whatsapp" | "either";
  contact_language: "ur" | "pa" | "en" | null;
  best_time: string | null;
}

export interface LawyerProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  organisation: string | null;
}

export interface MessageRow {
  id: number;
  from_family: boolean;
  body: string;
  created_at: string;
}

export const CHANNEL_LABEL = { call: "Phone call", whatsapp: "WhatsApp", either: "Call or WhatsApp" } as const;
export const LANGUAGE_LABEL = { ur: "Urdu", pa: "Punjabi", en: "English" } as const;
