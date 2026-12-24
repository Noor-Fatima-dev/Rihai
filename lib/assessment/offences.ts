import type { OffenceInfo } from "./types.ts";

// Seed catalogue of common Pakistan Penal Code offences.
//
// IMPORTANT: every entry starts with reviewedByLawyer: false. A lawyer must
// check bailability and maximum punishment against the current PPC and CrPC
// Schedule II before setting it to true. Unreviewed entries still work, but
// every assessment that uses one carries a lawyer check saying so.
//
// A section that is not listed here is reported as unknown. It is never
// treated as bailable or non-bailable by default.
const CATALOGUE: OffenceInfo[] = [
  { section: "PPC 147", title: "Rioting", bailable: true, maxPunishment: 2, reviewedByLawyer: false },
  { section: "PPC 186", title: "Obstructing public servant", bailable: true, maxPunishment: 0.25, reviewedByLawyer: false },
  { section: "PPC 302", title: "Qatl-i-amd", bailable: false, maxPunishment: "death", reviewedByLawyer: false },
  { section: "PPC 324", title: "Attempt to commit qatl-i-amd", bailable: false, maxPunishment: 10, reviewedByLawyer: false },
  { section: "PPC 379", title: "Theft", bailable: false, maxPunishment: 3, reviewedByLawyer: false },
  { section: "PPC 380", title: "Theft in dwelling house", bailable: false, maxPunishment: 7, reviewedByLawyer: false },
  { section: "PPC 392", title: "Robbery", bailable: false, maxPunishment: 10, reviewedByLawyer: false },
  { section: "PPC 395", title: "Dacoity", bailable: false, maxPunishment: "life", reviewedByLawyer: false },
  { section: "PPC 411", title: "Dishonestly receiving stolen property", bailable: false, maxPunishment: 3, reviewedByLawyer: false },
  { section: "PPC 427", title: "Mischief causing damage", bailable: true, maxPunishment: 2, reviewedByLawyer: false },
];

/**
 * Sections that only describe how people acted together (common intention,
 * common object). They carry no punishment of their own, so they are skipped.
 */
const JOINT_LIABILITY_SECTIONS = new Set(["PPC 34", "PPC 149"]);

const BY_SECTION = new Map(CATALOGUE.map((o) => [o.section, o]));

/**
 * Normalise "302 PPC", "ppc-302", "S. 302 P.P.C." to "PPC 302".
 * Returns null if the act is not named: we do not assume it is the PPC.
 */
export function normaliseSection(raw: string): string | null {
  const s = raw.toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
  if (!/\bPPC\b/.test(s)) return null;
  const num = s.replace(/\bPPC\b/, " ").match(/\b(\d{1,3}(?:-?[A-Z])?)\b/);
  if (!num) return null;
  // "489F" and "489-F" both become "489-F".
  return `PPC ${num[1].replace(/^(\d+)-?([A-Z])$/, "$1-$2")}`;
}

export type SectionLookup =
  | { kind: "offence"; offence: OffenceInfo }
  | { kind: "joint-liability"; section: string }
  | { kind: "unknown"; raw: string };

export function lookupSection(raw: string): SectionLookup {
  const section = normaliseSection(raw);
  if (section === null) return { kind: "unknown", raw };
  if (JOINT_LIABILITY_SECTIONS.has(section)) return { kind: "joint-liability", section };
  const offence = BY_SECTION.get(section);
  return offence ? { kind: "offence", offence } : { kind: "unknown", raw };
}
