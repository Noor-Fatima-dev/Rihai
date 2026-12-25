import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { INTERVIEW_QUESTIONS, MAX_BATCH, askableQuestions, planSave, toBatches, toStoredValue } from "./interview.ts";

const q = (id: string) => INTERVIEW_QUESTIONS.find((x) => x.id === id)!;

describe("askableQuestions", () => {
  test("only what the rules engine says is missing, in a fixed order", () => {
    const out = askableQuestions(["hasLawyer", "arrestDate", "sex"], {});
    assert.deepEqual(out.map((x) => x.id), ["arrestDate", "sex", "hasLawyer"]);
  });

  test("facts that are not family questions are never asked", () => {
    const out = askableQuestions(["sections", "delayCausedByAccused", "arrestDate"], {});
    assert.deepEqual(out.map((x) => x.id), ["arrestDate"]);
  });

  test("a fact the family already said they don't know is not asked again", () => {
    const out = askableQuestions(["arrestDate", "sex"], { arrest_date: "unknown" });
    assert.deepEqual(out.map((x) => x.id), ["sex"]);
  });
});

describe("toBatches", () => {
  test("never more than four at a time", () => {
    const batches = toBatches(INTERVIEW_QUESTIONS);
    for (const b of batches) assert.ok(b.length <= MAX_BATCH && b.length > 0);
    assert.equal(batches.flat().length, INTERVIEW_QUESTIONS.length);
  });

  test("order is kept and a small group is not stranded alone", () => {
    const batches = toBatches(INTERVIEW_QUESTIONS);
    assert.deepEqual(batches.flat().map((x) => x.id), INTERVIEW_QUESTIONS.map((x) => x.id));
    // 8 questions: arrest (4), then person+legal (4)
    assert.deepEqual(batches.map((b) => b.length), [4, 4]);
  });

  test("a few questions make one screen, none make none", () => {
    assert.equal(toBatches(askableQuestions(["sex", "age"], {})).length, 1);
    assert.equal(toBatches([]).length, 0);
  });
});

describe("toStoredValue", () => {
  test("yes/no become booleans, don't know becomes unknown", () => {
    assert.deepEqual(toStoredValue(q("inCustody"), "yes"), { answered: true, value: true });
    assert.deepEqual(toStoredValue(q("inCustody"), "no"), { answered: true, value: false });
    assert.deepEqual(toStoredValue(q("inCustody"), ""), { answered: true, value: null });
  });
  test("not answering is different from don't know", () => {
    assert.deepEqual(toStoredValue(q("inCustody"), null), { answered: false, value: null });
  });
  test("values outside the allowed set are not accepted", () => {
    assert.equal(toStoredValue(q("inCustody"), "maybe").answered, false);
    assert.equal(toStoredValue(q("bailStatus"), "granted").answered, false);
    assert.equal(toStoredValue(q("bailStatus"), "released").answered, true);
    assert.equal(toStoredValue(q("age"), "130").answered, false);
    assert.equal(toStoredValue(q("age"), "34").value, 34);
    assert.equal(toStoredValue(q("arrestDate"), "5 October").answered, false);
    assert.equal(toStoredValue(q("arrestDate"), "2026-10-05").value, "2026-10-05");
  });
});

describe("planSave", () => {
  const qs = [q("arrestDate"), q("inCustody"), q("hasLawyer")];

  test("answers are saved as from the family; a blank is asked again, not saved", () => {
    const r = planSave(qs, { arrestDate: "2026-10-05", inCustody: "yes", hasLawyer: null }, {}, false);
    assert.deepEqual(r.updates, { arrest_date: "2026-10-05", in_custody: true });
    assert.equal(r.sources.arrest_date, "family");
    assert.deepEqual(r.unanswered.map((x) => x.id), ["hasLawyer"]);
    assert.equal("has_lawyer" in r.sources, false);
  });

  test("after the follow-up, a blank is recorded as unknown so it is never asked again", () => {
    const r = planSave([q("hasLawyer")], { hasLawyer: null }, {}, true);
    assert.deepEqual(r.updates, { has_lawyer: null });
    assert.equal(r.sources.has_lawyer, "unknown");
    assert.equal(r.unanswered.length, 0);
  });

  test("an explicit don't know is saved at once as unknown", () => {
    const r = planSave([q("inCustody")], { inCustody: "" }, {}, false);
    assert.deepEqual(r.updates, { in_custody: null });
    assert.equal(r.sources.in_custody, "unknown");
    assert.equal(r.unanswered.length, 0);
  });

  test("existing sources are kept", () => {
    const r = planSave([q("sex")], { sex: "female" }, { police_station: "fir" }, false);
    assert.equal(r.sources.police_station, "fir");
    assert.equal(r.sources.sex, "family");
  });
});
