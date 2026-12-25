import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  agreementCounts,
  attachStandaloneAct,
  checkSummary,
  mergeReadings,
  parseReading,
  type ExtractionResult,
  type FirReading,
} from "./extraction.ts";

const f = (value: string, textAsWritten = value) => ({ found: value !== "", value, textAsWritten });
function reading(over: Partial<FirReading> = {}): FirReading {
  return {
    firNumber: f("254"),
    firDate: f("29/5/08"),
    policeStation: f("چناب نگر"),
    district: f("جھنگ"),
    sections: ["285", "337H2", "298-C PPC"],
    allegationSummary: "",
    ...over,
  };
}

describe("parseReading", () => {
  test("parses a normal response and cleans lists", () => {
    const { reading: r } = parseReading(
      JSON.stringify({
        fir_number: { found: true, value: "254", text_as_written: "254" },
        fir_date: { found: false, value: "", text_as_written: "" },
        police_station: { found: true, value: "Chenab Nagar", text_as_written: "چناب نگر" },
        sections: ["337H2", " 285 ", "", 7],
      }),
    );
    assert.equal(r.firNumber.value, "254");
    assert.equal(r.firDate.found, false);
    assert.deepEqual(r.sections, ["337H2", "285"]);
  });

  test("a field marked found but empty is not found", () => {
    const { reading: r } = parseReading(JSON.stringify({ fir_number: { found: true, value: "", text_as_written: "" } }));
    assert.equal(r.firNumber.found, false);
  });

  test("wrong types never throw and never invent values", () => {
    const { reading: r } = parseReading(JSON.stringify({ fir_number: "254", sections: "302", allegation_summary: 5 }));
    assert.equal(r.firNumber.found, false);
    assert.deepEqual(r.sections, []);
    assert.equal(r.allegationSummary, "");
  });

  test("rejects non-JSON and non-objects", () => {
    for (const bad of ["not json", "[]", "null"]) assert.throws(() => parseReading(bad));
  });

  test("long text and lists are clipped", () => {
    const { reading: r } = parseReading(
      JSON.stringify({
        police_station: { found: true, value: "x".repeat(5000), text_as_written: "y" },
        sections: Array.from({ length: 100 }, (_, i) => String(i)),
      }),
    );
    assert.equal(r.policeStation.value.length, 200);
    assert.equal(r.sections.length, 20);
  });

  test("a rejected summary is dropped and the reason kept", () => {
    const out = parseReading(JSON.stringify({ allegation_summary: "The accused is guilty of theft." }));
    assert.equal(out.reading.allegationSummary, "");
    assert.match(out.summaryRejected ?? "", /does not start/);
  });
});

describe("attachStandaloneAct", () => {
  test("a separate Act item is attached to each section", () => {
    assert.deepEqual(attachStandaloneAct(["285", "337H2", "298-C", "PPC"]), ["285 PPC", "337H2 PPC", "298-C PPC"]);
  });
  test("sections that already name an Act keep it", () => {
    assert.deepEqual(attachStandaloneAct(["285", "302 PPC", "PPC"]), ["285 PPC", "302 PPC"]);
  });
  test("works with the Urdu abbreviation", () => {
    assert.deepEqual(attachStandaloneAct(["302", "ت پ"]), ["302 ت پ"]);
  });
  test("never adds an Act that is not in the list", () => {
    assert.deepEqual(attachStandaloneAct(["285", "337H2"]), ["285", "337H2"]);
  });
  test("an Act with no sections is left alone", () => {
    assert.deepEqual(attachStandaloneAct(["PPC"]), ["PPC"]);
  });
});

describe("checkSummary", () => {
  const ok = "The FIR alleges that the accused set off fireworks near a public road.";
  test("accepts a neutral allegation", () => assert.equal(checkSummary(ok).ok, true));
  test("must start with 'The FIR alleges' or 'reports'", () => {
    assert.equal(checkSummary("Someone did something.").ok, false);
    assert.equal(checkSummary("The FIR reports a fire at a shop.").ok, true);
  });
  test("rejects language that asserts guilt", () => {
    for (const s of ["The FIR alleges the accused is guilty.", "The FIR alleges the culprit fled.", "The FIR alleges he committed the murder."]) {
      assert.equal(checkSummary(s).ok, false, s);
    }
  });
  test("rejects long numbers (phone or ID) in any digits", () => {
    assert.equal(checkSummary("The FIR alleges a call from 03001234567.").ok, false);
    assert.equal(checkSummary("The FIR alleges ID 3520112345671 was used.").ok, false);
    assert.equal(checkSummary("The FIR alleges a call from ۰۳۰۰۱۲۳۴۵۶۷.").ok, false);
  });
  test("rejects the person's name", () => {
    assert.equal(checkSummary("The FIR alleges that Farhat Ali took a bag.", "Farhat Ali").ok, false);
    assert.equal(checkSummary(ok, "Farhat Ali").ok, true);
  });
  test("rejects empty and over-long text", () => {
    assert.equal(checkSummary("").ok, false);
    assert.equal(checkSummary("The FIR alleges " + "x".repeat(400)).ok, false);
    assert.equal(checkSummary(undefined).ok, false);
  });
});

describe("mergeReadings", () => {
  test("identical readings agree on everything", () => {
    const { agreement, alternatives } = mergeReadings(reading(), reading());
    assert.ok(Object.values(agreement).every((a) => a === "agree"));
    assert.deepEqual(alternatives, {});
  });

  test("spacing, case, digit script and 'PPC' do not count as disagreement", () => {
    const b = reading({ sections: ["۲۸۵", "337-H2 ppc", "298C"], firDate: f("29 / 5 / 08") });
    const { agreement } = mergeReadings(reading(), b);
    assert.equal(agreement.sections, "agree");
    assert.equal(agreement.firDate, "agree");
  });

  test("a differing date is flagged, first reading kept, other shown", () => {
    const { fir, agreement, alternatives } = mergeReadings(reading(), reading({ firDate: f("28/5/08") }));
    assert.equal(agreement.firDate, "disagree");
    assert.equal(fir.firDate.value, "29/5/08");
    assert.equal(alternatives.firDate, "28/5/08");
    assert.equal(agreement.firNumber, "agree");
  });

  test("found vs not found is a disagreement, and the found value is kept", () => {
    const { fir, agreement, alternatives } = mergeReadings(reading({ district: f("") }), reading());
    assert.equal(agreement.district, "disagree");
    assert.equal(fir.district.value, "جھنگ");
    assert.equal(alternatives.district, "not found");
  });

  test("different section lists disagree", () => {
    const { agreement, alternatives } = mergeReadings(reading(), reading({ sections: ["302"] }));
    assert.equal(agreement.sections, "disagree");
    assert.equal(alternatives.sections, "302");
  });

  test("with one reading nothing counts as checked", () => {
    const { agreement } = mergeReadings(reading(), null);
    assert.ok(Object.values(agreement).every((a) => a === "single"));
  });

  test("the summary comes from whichever reading has one", () => {
    const s = "The FIR alleges a fire at a shop.";
    assert.equal(mergeReadings(reading(), reading({ allegationSummary: s })).fir.allegationSummary, s);
  });

  test("agreementCounts ignores unchecked fields", () => {
    const m = mergeReadings(reading(), reading({ firDate: f("1/1/01") }));
    const r = { version: 2, ...m, trace: {} } as unknown as ExtractionResult;
    assert.deepEqual(agreementCounts(r), { agreed: 4, total: 5 });
  });
});
