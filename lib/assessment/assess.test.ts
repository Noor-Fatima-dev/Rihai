import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { assessCase, rankCases, priorityLevel } from "./assess.ts";
import { REFERENCES } from "./references.ts";
import { normaliseSection, lookupSection, expandSections } from "./offences.ts";
import type { CaseFacts } from "./types.ts";

const AS_OF = "2026-12-24";

/** A fully known adult male, in custody, with a lawyer. Override per test. */
function facts(overrides: Partial<CaseFacts> = {}): CaseFacts {
  return {
    sections: ["PPC 379"],
    arrestDate: "2026-11-24",
    inCustody: true,
    trialConcluded: false,
    sex: "male",
    age: 30,
    sickOrInfirm: false,
    hasLawyer: true,
    delayCausedByAccused: false,
    bailStatus: "none",
    ...overrides,
  };
}

describe("section normalisation", () => {
  test("accepts common spellings", () => {
    assert.equal(normaliseSection("302 PPC"), "PPC 302");
    assert.equal(normaliseSection("ppc-302"), "PPC 302");
    assert.equal(normaliseSection("S. 302 P.P.C."), "PPC 302");
    assert.equal(normaliseSection("489F PPC"), "PPC 489-F");
    assert.equal(normaliseSection("PPC 489-F"), "PPC 489-F");
  });

  test("does not assume the act when it is not named", () => {
    assert.equal(normaliseSection("302"), null);
    assert.equal(lookupSection("302").kind, "unknown");
  });

  test("splits slash lists and reads Urdu notation and digits", () => {
    assert.deepEqual(expandSections("302/324/34 PPC"), ["PPC 302", "PPC 324", "PPC 34"]);
    assert.deepEqual(expandSections("302/34 ت پ"), ["PPC 302", "PPC 34"]);
    assert.deepEqual(expandSections("۳۰۲/۳۴ ت.پ"), ["PPC 302", "PPC 34"]);
    assert.deepEqual(expandSections("دفعہ 379 تعزیرات پاکستان"), ["PPC 379"]);
    assert.deepEqual(expandSections("P. P. C. 380"), ["PPC 380"]);
  });

  test("keeps sub-clauses, in any common spelling", () => {
    for (const w of ["337H2 PPC", "337-H2 PPC", "337-H(2) PPC", "337-h (2) ت پ"]) {
      assert.deepEqual(expandSections(w), ["PPC 337-H(2)"], w);
    }
    assert.deepEqual(expandSections("337-F(i) PPC"), ["PPC 337-F(i)"]);
    assert.deepEqual(expandSections("324/337-F(ii) PPC"), ["PPC 324", "PPC 337-F(ii)"]);
    assert.deepEqual(expandSections("337H2/285/298-C PPC"), ["PPC 337-H(2)", "PPC 285", "PPC 298-C"]);
  });

  test("a sub-clause is never treated as its parent section", () => {
    // 337-H(2) is not in the catalogue, and must not fall back to 337-H.
    assert.equal(lookupSection("337H2 PPC").kind, "unknown");
  });

  test("a bare number after a section is its own section, not a sub-clause", () => {
    assert.deepEqual(expandSections("302 34 PPC"), ["PPC 302", "PPC 34"]);
  });

  test("does not split when the act is missing or another law is mixed in", () => {
    assert.deepEqual(expandSections("302/34"), ["302/34"]);
    assert.deepEqual(expandSections("9(c) CNSA 302 PPC"), ["9(c) CNSA 302 PPC"]);
    assert.deepEqual(expandSections("   "), []);
  });

  test("joint-liability sections are recognised, not unknown", () => {
    assert.equal(lookupSection("34 PPC").kind, "joint-liability");
  });
});

describe("bail category", () => {
  test("all bailable offences -> BAILABLE", () => {
    const a = assessCase(facts({ sections: ["PPC 147", "PPC 186"] }), AS_OF);
    assert.equal(a.category, "BAILABLE");
  });

  test("one non-bailable offence makes the case not bailable", () => {
    const a = assessCase(facts({ sections: ["PPC 147", "PPC 379"] }), AS_OF);
    assert.equal(a.category, "NON_BAILABLE_ORDINARY");
  });

  test("bailable + unknown section is not called bailable", () => {
    const a = assessCase(facts({ sections: ["PPC 147", "PPC 999"] }), AS_OF);
    assert.equal(a.category, "NEEDS_INFORMATION");
    assert.deepEqual(a.unknownSections, ["PPC 999"]);
    // The sections were given; they are unrecognised, not missing.
    assert.ok(!a.missing.includes("sections"));
    assert.ok(a.reasons.some((r) => r.code === "UNRECOGNISED_SECTIONS"));
  });

  test("10 years punishment is prohibitory", () => {
    const a = assessCase(facts({ sections: ["PPC 324"] }), AS_OF);
    assert.equal(a.category, "PROHIBITORY");
  });

  test("a known prohibitory offence decides even with an unknown section", () => {
    const a = assessCase(facts({ sections: ["PPC 302", "PPC 999"] }), AS_OF);
    assert.equal(a.category, "PROHIBITORY");
  });

  test("prohibitory + woman -> concession", () => {
    const a = assessCase(facts({ sections: ["PPC 302"], sex: "female" }), AS_OF);
    assert.equal(a.category, "PROHIBITORY_CONCESSION");
  });

  test("prohibitory + under 16 -> concession, with juvenile check", () => {
    const a = assessCase(facts({ sections: ["PPC 392"], age: 15 }), AS_OF);
    assert.equal(a.category, "PROHIBITORY_CONCESSION");
    assert.ok(a.lawyerChecks.some((c) => c.code === "JUVENILE"));
  });

  test("prohibitory + sick -> concession", () => {
    const a = assessCase(facts({ sections: ["PPC 395"], sickOrInfirm: true }), AS_OF);
    assert.equal(a.category, "PROHIBITORY_CONCESSION");
  });

  test("prohibitory with unknown concession facts lists them as missing", () => {
    const a = assessCase(
      facts({ sections: ["PPC 302"], sex: null, age: null, sickOrInfirm: null }),
      AS_OF,
    );
    assert.equal(a.category, "PROHIBITORY");
    for (const f of ["sex", "age", "sickOrInfirm"] as const) assert.ok(a.missing.includes(f), f);
  });

  test("only section 34 -> needs information", () => {
    const a = assessCase(facts({ sections: ["PPC 34"] }), AS_OF);
    assert.equal(a.category, "NEEDS_INFORMATION");
    assert.ok(a.lawyerChecks.some((c) => c.code === "NO_SUBSTANTIVE_OFFENCE"));
  });

  test("no sections -> needs information", () => {
    const a = assessCase(facts({ sections: [] }), AS_OF);
    assert.equal(a.category, "NEEDS_INFORMATION");
    assert.ok(a.missing.includes("sections"));
  });

  test("a slash list in one entry is assessed section by section", () => {
    const a = assessCase(facts({ sections: ["147/379 PPC"] }), AS_OF);
    assert.equal(a.category, "NON_BAILABLE_ORDINARY");
    const b = assessCase(facts({ sections: ["302/34 ت پ"] }), AS_OF);
    assert.equal(b.category, "PROHIBITORY");
  });

  test("bail granted but surety unpaid comes first", () => {
    const a = assessCase(facts({ sections: ["PPC 302"], bailStatus: "granted_surety_unpaid" }), AS_OF);
    assert.equal(a.category, "BAIL_GRANTED_SURETY_UNPAID");
    assert.ok(a.lawyerChecks.some((c) => c.code === "CHECK_SURETY"));
  });

  test("released -> NOT_APPLICABLE", () => {
    assert.equal(assessCase(facts({ bailStatus: "released" }), AS_OF).category, "NOT_APPLICABLE");
  });

  test("unknown bail status is reported as missing", () => {
    assert.ok(assessCase(facts({ bailStatus: null }), AS_OF).missing.includes("bailStatus"));
  });

  test("every result flags unreviewed offence data", () => {
    const a = assessCase(facts(), AS_OF);
    assert.ok(a.lawyerChecks.some((c) => c.code === "OFFENCE_DATA_UNREVIEWED"));
  });
});

describe("statutory delay", () => {
  test("man, non-death offence, just over 1 year -> STATUTORY_DELAY", () => {
    const a = assessCase(facts({ sections: ["PPC 324"], arrestDate: "2025-12-23" }), AS_OF);
    assert.equal(a.category, "STATUTORY_DELAY");
    assert.equal(a.statutoryLimitDays, 365);
    assert.ok(a.lawyerChecks.some((c) => c.code === "CHECK_STATUTORY_EXCEPTIONS"));
  });

  test("exactly 1 year is not yet past the limit", () => {
    const a = assessCase(facts({ sections: ["PPC 324"], arrestDate: "2025-12-24" }), AS_OF);
    assert.equal(a.category, "PROHIBITORY");
  });

  test("man, death offence: 18 months is not enough, 25 months is", () => {
    const short = assessCase(facts({ sections: ["PPC 302"], arrestDate: "2025-06-24" }), AS_OF);
    assert.equal(short.category, "PROHIBITORY");
    const long = assessCase(facts({ sections: ["PPC 302"], arrestDate: "2024-11-24" }), AS_OF);
    assert.equal(long.category, "STATUTORY_DELAY");
  });

  test("woman, non-death offence: 7 months passes the 6-month limit", () => {
    const a = assessCase(
      facts({ sections: ["PPC 379"], sex: "female", arrestDate: "2026-05-24" }),
      AS_OF,
    );
    assert.equal(a.category, "STATUTORY_DELAY");
  });

  test("unknown sex between 6 and 12 months: does not guess, asks for sex", () => {
    const a = assessCase(facts({ sections: ["PPC 379"], sex: null, arrestDate: "2026-03-01" }), AS_OF);
    assert.equal(a.category, "NON_BAILABLE_ORDINARY");
    assert.ok(a.missing.includes("sex"));
    assert.equal(a.statutoryLimitDays, null);
  });

  test("unknown sex but past every possible limit -> STATUTORY_DELAY", () => {
    const a = assessCase(facts({ sections: ["PPC 379"], sex: null, arrestDate: "2025-01-01" }), AS_OF);
    assert.equal(a.category, "STATUTORY_DELAY");
  });

  test("unknown section and 18 months: cannot tell if 1- or 2-year limit applies", () => {
    const a = assessCase(facts({ sections: ["PPC 999"], arrestDate: "2025-06-24" }), AS_OF);
    assert.equal(a.category, "NEEDS_INFORMATION");
  });

  test("delay caused by accused: statutory ground not used", () => {
    const a = assessCase(
      facts({ sections: ["PPC 324"], arrestDate: "2024-01-01", delayCausedByAccused: true }),
      AS_OF,
    );
    assert.equal(a.category, "PROHIBITORY");
    assert.ok(a.reasons.some((r) => r.code === "DELAY_BY_ACCUSED"));
  });

  test("unknown delay cause: statutory ground given, lawyer must confirm", () => {
    const a = assessCase(
      facts({ sections: ["PPC 324"], arrestDate: "2024-01-01", delayCausedByAccused: null }),
      AS_OF,
    );
    assert.equal(a.category, "STATUTORY_DELAY");
    assert.ok(a.missing.includes("delayCausedByAccused"));
    assert.ok(a.lawyerChecks.some((c) => c.code === "CHECK_DELAY_CAUSE"));
  });

  test("bailable stays BAILABLE even after a long time", () => {
    const a = assessCase(facts({ sections: ["PPC 147"], arrestDate: "2024-01-01" }), AS_OF);
    assert.equal(a.category, "BAILABLE");
  });
});

describe("dates and scope", () => {
  test("missing arrest date is reported, not guessed", () => {
    const a = assessCase(facts({ arrestDate: null }), AS_OF);
    assert.equal(a.daysInCustody, null);
    assert.ok(a.missing.includes("arrestDate"));
  });

  test("future or malformed arrest date is treated as missing", () => {
    for (const d of ["2027-01-01", "2026-02-30", "24/12/2026"]) {
      const a = assessCase(facts({ arrestDate: d }), AS_OF);
      assert.equal(a.daysInCustody, null, d);
      assert.ok(a.lawyerChecks.some((c) => c.code === "ARREST_DATE_INVALID"), d);
    }
  });

  test("invalid asOf throws", () => {
    assert.throws(() => assessCase(facts(), "yesterday"));
  });

  test("trial concluded -> NOT_APPLICABLE", () => {
    assert.equal(assessCase(facts({ trialConcluded: true }), AS_OF).category, "NOT_APPLICABLE");
  });

  test("not in custody -> NOT_APPLICABLE", () => {
    assert.equal(assessCase(facts({ inCustody: false }), AS_OF).category, "NOT_APPLICABLE");
  });

  test("same input gives the same output", () => {
    const f = facts({ sections: ["PPC 302", "PPC 34"], sex: null });
    assert.deepEqual(assessCase(f, AS_OF), assessCase(f, AS_OF));
  });
});

describe("priority", () => {
  test("levels by score", () => {
    assert.equal(priorityLevel(70), "URGENT");
    assert.equal(priorityLevel(45), "HIGH");
    assert.equal(priorityLevel(20), "MEDIUM");
    assert.equal(priorityLevel(19), "LOW");
  });

  test("bailable, held 6 months, no lawyer -> URGENT", () => {
    const a = assessCase(
      facts({ sections: ["PPC 147"], arrestDate: "2026-06-24", hasLawyer: false }),
      AS_OF,
    );
    // 50 category + 12 custody (6 months) + 20 no lawyer
    assert.equal(a.priority.score, 82);
    assert.equal(a.priority.level, "URGENT");
  });

  test("custody points are capped", () => {
    const a = assessCase(facts({ sections: ["PPC 302"], arrestDate: "2025-06-24" }), AS_OF);
    // 5 category + 30 (capped) custody
    assert.equal(a.priority.score, 35);
  });

  test("unknown facts never add points and are flagged", () => {
    const a = assessCase(
      facts({ hasLawyer: null, age: null, sex: null, sickOrInfirm: null, arrestDate: null }),
      AS_OF,
    );
    assert.equal(a.priority.score, 20); // category only
    assert.ok(a.lawyerChecks.some((c) => c.code === "PRIORITY_MAY_BE_LOW"));
  });

  test("ranking: highest score first, then longest custody", () => {
    const urgent = { id: "a", assessment: assessCase(facts({ sections: ["PPC 147"], hasLawyer: false }), AS_OF) };
    const lowOld = { id: "b", assessment: assessCase(facts({ arrestDate: "2026-10-24" }), AS_OF) };
    const lowNew = { id: "c", assessment: assessCase(facts({ arrestDate: "2026-10-25" }), AS_OF) };
    const ranked = rankCases([lowNew, urgent, lowOld]).map((c) => c.id);
    assert.deepEqual(ranked, ["a", "b", "c"]);
  });
});

describe("legal basis (the reference check)", () => {
  const ids = (f: Partial<CaseFacts>) => assessCase(facts(f), AS_OF).legalBasis.map((r) => r.id);

  test("each category cites the provision it relied on", () => {
    assert.deepEqual(ids({ sections: ["PPC 147"] }), ["CRPC_496"]);
    assert.deepEqual(ids({ sections: ["PPC 379"] }), ["CRPC_497_1"]);
    assert.deepEqual(ids({ sections: ["PPC 302"] }), ["CRPC_497_1", "CRPC_497_2"]);
    assert.deepEqual(ids({ sections: ["PPC 302"], sex: "female" }), ["CRPC_497_1", "CRPC_497_1_FIRST_PROVISO"]);
    assert.deepEqual(ids({ sections: ["PPC 324"], arrestDate: "2025-12-23" }), ["CRPC_497_1_THIRD_PROVISO"]);
    assert.deepEqual(ids({ bailStatus: "granted_surety_unpaid" }), ["CRPC_498"]);
  });

  test("a minor also cites the juvenile law", () => {
    assert.ok(ids({ sections: ["PPC 379"], age: 15 }).includes("JJSA_2018"));
    assert.ok(!ids({ sections: ["PPC 379"], age: 30 }).includes("JJSA_2018"));
  });

  test("nothing is cited when nothing was applied", () => {
    assert.deepEqual(ids({ sections: ["PPC 999"] }), []); // needs information
    assert.deepEqual(ids({ trialConcluded: true }), []); // not applicable
  });

  test("every citation comes from the curated table and is marked unreviewed until a lawyer checks it", () => {
    for (const f of [{ sections: ["PPC 302"] }, { sections: ["PPC 147"] }, { sections: ["PPC 379"], age: 12 }]) {
      for (const r of assessCase(facts(f), AS_OF).legalBasis) {
        assert.ok(r.id in REFERENCES, r.id);
        assert.equal(r.reviewedByLawyer, false);
        assert.ok(r.citation.length > 0 && r.summary.length > 0);
      }
    }
  });

  test("recognised offences are listed; unrecognised ones are not invented", () => {
    const a = assessCase(facts({ sections: ["PPC 302", "PPC 999"] }), AS_OF);
    assert.deepEqual(a.offences.map((o) => o.section), ["PPC 302"]);
    assert.deepEqual(a.unknownSections, ["PPC 999"]);
    assert.equal(a.offences[0].reviewedByLawyer, false);
  });
});
