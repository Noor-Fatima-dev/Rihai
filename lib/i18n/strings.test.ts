import { test } from "node:test";
import assert from "node:assert/strict";
import { LISTEN_KEYS, STRINGS, translate, type Key } from "./strings.ts";

const keys = Object.keys(STRINGS.en) as Key[];

test("every English string has an Urdu one, and no extras", () => {
  assert.deepEqual(Object.keys(STRINGS.ur).sort(), [...keys].sort());
});

test("Urdu strings are not empty and keep the same {placeholders} as English", () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const k of keys) {
    assert.ok(STRINGS.ur[k].trim().length > 0, `empty Urdu for ${k}`);
    assert.equal(holes(STRINGS.ur[k]), holes(STRINGS.en[k]), `placeholders differ for ${k}`);
  }
});

test("Urdu strings contain Urdu script (not left in English by mistake)", () => {
  for (const k of keys) assert.match(STRINGS.ur[k], /[\u0600-\u06FF]/, `no Urdu script in ${k}`);
});

test("translate fills placeholders and falls back safely", () => {
  assert.equal(translate("en", "sum.daysHeld", { n: 85 }), "In custody for 85 days, going by the arrest date given.");
  assert.match(translate("ur", "sum.daysHeld", { n: 85 }), /85/);
  assert.equal(translate("en", "nope" as Key), "nope");
});

test("every spoken string exists", () => {
  for (const k of LISTEN_KEYS) assert.ok(k in STRINGS.ur, k);
});

test("wording never promises release or calls anyone guilty", () => {
  const bad = /will be released|you will get bail|is guilty/i;
  for (const k of keys) {
    // A sentence that says "does not / cannot / not ..." is a disclaimer, which is what we want.
    const claims = STRINGS.en[k].split(/(?<=[.!?])\s+/).filter((sentence) => !/\b(not|cannot)\b/i.test(sentence));
    for (const sentence of claims) assert.doesNotMatch(sentence, bad, `${k}: ${sentence}`);
  }
});
