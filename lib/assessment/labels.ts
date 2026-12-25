import type { CaseFacts } from "./types.ts";

/** Plain names for each fact, used in messages shown to people. */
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
