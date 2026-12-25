// The legal provisions the rules engine relies on, in one curated table.
//
// Rule: a provision is only ever cited if it is in this table. Nothing here is
// written by an AI at run time. The wording is a short paraphrase, kept
// deliberately plain.
//
// IMPORTANT: no lawyer has reviewed these paraphrases yet. Every entry says so,
// and the lawyer view shows it. A lawyer should check each line against the
// current text of the law, then set reviewedByLawyer to true.

export interface LegalReference {
  id: string;
  citation: string;
  summary: string;
  reviewedByLawyer: boolean;
}

export const REFERENCES = {
  CRPC_496: {
    id: "CRPC_496",
    citation: "CrPC s.496",
    summary: "When a person is accused of a bailable offence, bail is a right.",
    reviewedByLawyer: false,
  },
  CRPC_497_1: {
    id: "CRPC_497_1",
    citation: "CrPC s.497(1)",
    summary:
      "In a non-bailable offence, bail is restricted where the offence is punishable with death, life imprisonment or imprisonment for ten years or more (the prohibitory clause).",
    reviewedByLawyer: false,
  },
  CRPC_497_1_FIRST_PROVISO: {
    id: "CRPC_497_1_FIRST_PROVISO",
    citation: "CrPC s.497(1), first proviso",
    summary: "Even within the prohibitory clause, a court may grant bail to a person under sixteen, a woman, or a person who is sick or infirm.",
    reviewedByLawyer: false,
  },
  CRPC_497_1_THIRD_PROVISO: {
    id: "CRPC_497_1_THIRD_PROVISO",
    citation: "CrPC s.497(1), third proviso",
    summary:
      "A person held beyond the statutory period (one year, or six months for a woman; for an offence punishable with death, two years, or one year for a woman) may be released on bail, unless an exception applies or the delay was caused by the accused.",
    reviewedByLawyer: false,
  },
  CRPC_497_2: {
    id: "CRPC_497_2",
    citation: "CrPC s.497(2)",
    summary: "Bail may be granted where there are not reasonable grounds to believe the accused committed the offence (further inquiry).",
    reviewedByLawyer: false,
  },
  CRPC_498: {
    id: "CRPC_498",
    citation: "CrPC s.498",
    summary: "A court may direct that a person be released on bail, and may reduce the amount of the bond or change its conditions.",
    reviewedByLawyer: false,
  },
  JJSA_2018: {
    id: "JJSA_2018",
    citation: "Juvenile Justice System Act 2018",
    summary: "Separate rules, including on bail, apply to a person under eighteen.",
    reviewedByLawyer: false,
  },
} as const satisfies Record<string, LegalReference>;

export type ReferenceId = keyof typeof REFERENCES;
