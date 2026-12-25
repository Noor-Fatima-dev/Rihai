import { test } from "node:test";
import assert from "node:assert/strict";
import { parseExtraction } from "./extraction.ts";

test("parses a normal response", () => {
  const e = parseExtraction(
    JSON.stringify({
      fir_number: { found: true, value: "254", text_as_written: "254" },
      fir_date: { found: false, value: "", text_as_written: "" },
      police_station: { found: true, value: "Chenab Nagar", text_as_written: "چناب نگر" },
      sections: ["337H2", " 285 ", "", 7],
      accused_names: ["A"],
    }),
  );
  assert.equal(e.firNumber.value, "254");
  assert.equal(e.firDate.found, false);
  assert.deepEqual(e.sections, ["337H2", "285"]);
  assert.equal(e.complainantName.found, false);
});

test("a field marked found but empty is not found", () => {
  const e = parseExtraction(JSON.stringify({ fir_number: { found: true, value: "", text_as_written: "" } }));
  assert.equal(e.firNumber.found, false);
});

test("missing or wrong-typed fields never throw and never invent values", () => {
  const e = parseExtraction(JSON.stringify({ fir_number: "254", sections: "302", accused_names: null }));
  assert.equal(e.firNumber.found, false);
  assert.deepEqual(e.sections, []);
  assert.deepEqual(e.accusedNames, []);
});

test("rejects non-JSON and non-objects", () => {
  assert.throws(() => parseExtraction("not json"));
  assert.throws(() => parseExtraction("[]"));
  assert.throws(() => parseExtraction("null"));
});

test("long text and long lists are clipped", () => {
  const e = parseExtraction(
    JSON.stringify({
      police_station: { found: true, value: "x".repeat(5000), text_as_written: "y" },
      sections: Array.from({ length: 100 }, (_, i) => String(i)),
    }),
  );
  assert.equal(e.policeStation.value.length, 200);
  assert.equal(e.sections.length, 20);
});
