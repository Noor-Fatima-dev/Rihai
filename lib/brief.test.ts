import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { assessCase } from "./assessment/index.ts";
import { buildBriefFacts, buildNarrativePrompt, checkNarrative, narrativeFacts, renderBrief, type BriefFacts } from "./brief.ts";
import type { CaseRow } from "./cases.ts";
import { toCaseFacts } from "./cases.ts";

const AS_OF = "2026-12-24";

function row(over: Partial<CaseRow> = {}): CaseRow {
  return {
    id: "c1", created_by: "u1", assigned_lawyer: "l1", person_name: "Farhat Ali", police_station: "City Station",
    sections: ["302 PPC", "34 PPC"], arrest_date: "2026-10-05", in_custody: true, bail_status: "none", trial_concluded: false,
    sex: "male", age: 34, sick_or_infirm: false, has_lawyer: false, delay_caused_by_accused: null,
    fact_sources: { arrest_date: "family", sections: "fir", police_station: "fir", in_custody: "family" },
    status: "lawyer_assigned", consent_at: "2026-12-01T00:00:00Z", consent_ai_at: null, tracking_code: "RH-X", created_at: "2026-12-01T00:00:00Z",
    ...over,
  } as CaseRow;
}
const facts = (over: Partial<CaseRow> = {}, summary = "The FIR alleges that the accused set off fireworks near a road."): BriefFacts => {
  const r = row(over);
  return buildBriefFacts(r, assessCase(toCaseFacts(r), AS_OF), summary, ["Sex"]);
};

describe("narrativeFacts: the only thing the AI is given", () => {
  test("lists confirmed facts and leaves out the unknown", () => {
    const lines = narrativeFacts(facts({ age: null, sex: null, has_lawyer: null }));
    assert.ok(lines.some((l) => l.startsWith("Date of arrest: 2026-10-05")));
    assert.ok(!lines.some((l) => l.startsWith("Age")));
    assert.ok(!lines.some((l) => l.startsWith("Sex")));
    assert.ok(!lines.some((l) => /lawyer/.test(l)));
  });

  test("never includes the person's name or contact details", () => {
    const prompt = buildNarrativePrompt(facts());
    assert.ok(!prompt.includes("Farhat"));
    assert.match(prompt, /ONLY the facts listed below/);
    assert.match(prompt, /Never state or imply that anyone is guilty/);
  });
});

describe("checkNarrative: the paragraph is rejected unless it is grounded", () => {
  const f = facts();
  const good = "It is alleged in the FIR that the accused set off fireworks near a road. The person in custody was arrested on 5 October 2026 and has been held for 80 days.";

  test("a grounded paragraph passes", () => {
    const days = f.daysInCustody;
    assert.equal(checkNarrative(good.replace("80", String(days)), f).ok, true);
  });

  test("a number that is not in the facts is rejected", () => {
    const r = checkNarrative("It is alleged in the FIR that something happened. The person was arrested on 5 October 2026 and is 41 years old.", f);
    assert.equal(r.ok, false);
    assert.match(r.ok ? "" : r.reason, /number that is not in the facts/);
  });

  test("a made-up date is rejected", () => {
    assert.equal(checkNarrative("It is alleged in the FIR that the event occurred. Arrested on 7 October 2026.", f).ok, false);
  });

  test("citing a law is rejected", () => {
    assert.equal(checkNarrative("It is alleged in the FIR that an offence under section 302 occurred.", f).ok, false);
    assert.equal(checkNarrative("It is alleged in the FIR that the person is liable under the PPC.", f).ok, false);
  });

  test("language that asserts guilt or predicts an outcome is rejected", () => {
    for (const s of [
      "It is alleged in the FIR that the accused is guilty of the offence.",
      "It is alleged in the FIR that an event occurred, and bail should be granted.",
      "It is alleged in the FIR that an event occurred. The person will be released.",
      "It is alleged in the FIR that the culprit set off fireworks.",
    ]) assert.equal(checkNarrative(s, f).ok, false, s);
  });

  test("an allegation must be presented as an allegation", () => {
    assert.equal(checkNarrative("The accused set off fireworks near a road.", f).ok, false);
  });

  test("the person's name must not appear", () => {
    assert.equal(checkNarrative("It is alleged in the FIR that Farhat set off fireworks.", f).ok, false);
  });

  test("empty, non-string and over-long text are rejected", () => {
    assert.equal(checkNarrative("", f).ok, false);
    assert.equal(checkNarrative(undefined, f).ok, false);
    assert.equal(checkNarrative("It is alleged " + "x".repeat(1000), f).ok, false);
  });

  test("when there is no allegation summary, no 'alleged' wording is required", () => {
    const g = facts({}, "");
    assert.equal(checkNarrative("The person in custody was arrested on 5 October 2026.", g).ok, true);
  });
});

describe("renderBrief", () => {
  const f = facts();
  const text = renderBrief(f, "It is alleged in the FIR that something occurred.", "2026-12-24T10:00:00Z");

  test("is clearly a draft, not for filing", () => {
    assert.match(text, /^DRAFT FOR A LAWYER'S REVIEW\. NOT FOR FILING\./);
    assert.match(text, /does not decide guilt or predict any outcome/);
  });

  test("tags each fact with where it came from", () => {
    assert.match(text, /Date of arrest: 5 Oct 2026 \[stated by the family\]/);
    assert.match(text, /Police station: City Station \[read from the FIR and confirmed by the family\]/);
  });

  test("says 'not stated' instead of inventing a missing fact", () => {
    const t = renderBrief(facts({ age: null, sex: null, arrest_date: null }), null, "2026-12-24T10:00:00Z");
    assert.match(t, /Age: not stated/);
    assert.match(t, /Sex: not stated/);
    assert.match(t, /Date of arrest: not stated/);
  });

  test("offences and provisions come from the tables, and are marked unreviewed", () => {
    assert.match(text, /PPC 302, Qatl-i-amd: non-bailable; maximum punishment death \(offence data not yet reviewed by a lawyer\)/);
    assert.match(text, /CrPC s\.497\(1\)/);
    assert.match(text, /\[not yet reviewed\]/);
  });

  test("works without an AI paragraph", () => {
    const t = renderBrief(f, null, "2026-12-24T10:00:00Z");
    assert.match(t, /No narrative paragraph was produced/);
    assert.match(t, /3\. STATEMENT OF FACTS/);
  });

  test("lists what is still unknown and what to verify", () => {
    assert.match(text, /7\. TO VERIFY/);
    assert.match(text, /Still unknown: Sex\./);
  });

  test("the brief never contains the family's contact details", () => {
    assert.doesNotMatch(text, /\b92\d{9,10}\b|phone|WhatsApp/i);
  });
});
