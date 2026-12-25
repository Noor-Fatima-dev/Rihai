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

/** Urdu (۰-۹) and Arabic (٠-٩) digits to ASCII. */
export function toAsciiDigits(s: string): string {
  return s
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Uppercase, drop dots, and write the Penal Code as "PPC" whether it was
 * written "P.P.C.", "ت پ" / "ت.پ" or "تعزیرات پاکستان".
 */
function clean(raw: string): string {
  return toAsciiDigits(raw)
    .replace(/تعزیرات\s*پاکستان|ت\s*\.?\s*پ/g, " PPC ")
    .toUpperCase()
    .replace(/\./g, "")
    .replace(/\bP ?P ?C\b/g, "PPC")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Other laws that can appear next to the PPC in one string. If one does,
 * we cannot tell which numbers belong to which law, so we don't split it.
 */
const OTHER_ACTS = /\b(CNSA|ATA|CRPC|MPO|PECA|ARMS|ORDINANCE|ACT)\b/;

// A section number, an optional letter, and (only with a letter) an optional
// sub-clause: "302", "489F", "337-H2", "337-H(2)", "337-F(i)".
// A bracketed sub-clause may have spaces around it; an unbracketed one must touch the letter.
const SECTION_TOKEN =
  /(?<![\w])(\d{1,3})(?:-?([A-Z])(?:\s?\(\s?(\d{1,2}|[IVX]{1,4})\s?\)|(\d{1,2}|[IVX]{1,4}))?)?(?!\w)/g;

/**
 * Split one written entry into PPC sections:
 * "302/324/34 ت پ" -> ["PPC 302", "PPC 324", "PPC 34"]; "337H2 PPC" -> ["PPC 337-H(2)"].
 * Sub-clauses are kept because they can change the punishment: "337-H(2)" is
 * never treated as "337-H". If the PPC is not named, or another law is mixed
 * in, the entry is returned unchanged so it is reported as unknown. We never
 * assume it is the PPC.
 */
export function expandSections(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const s = clean(trimmed);
  if (!/\bPPC\b/.test(s) || OTHER_ACTS.test(s)) return [trimmed];
  const sections = [...s.replace(/\bPPC\b/g, " ").matchAll(SECTION_TOKEN)].map(
    ([, num, letter, bracketed, bare]) => {
      const sub = bracketed ?? bare;
      return `PPC ${num}${letter ? `-${letter}` : ""}${sub ? `(${sub.toLowerCase()})` : ""}`;
    },
  );
  if (sections.length === 0) return [trimmed];
  return [...new Set(sections)];
}

/**
 * Normalise a single section: "302 PPC", "ppc-302", "S. 302 P.P.C." -> "PPC 302".
 * Returns null if the act is not named or the entry holds several sections.
 */
export function normaliseSection(raw: string): string | null {
  const list = expandSections(raw);
  return list.length === 1 && list[0].startsWith("PPC ") ? list[0] : null;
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
