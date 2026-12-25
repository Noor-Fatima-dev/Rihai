import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPhone, normalisePkPhone } from "./phone.ts";

test("common ways of writing the same mobile number", () => {
  for (const n of ["0300-1234567", "+92 300 1234567", "0092 300 1234567", "3001234567", "92 300 1234567", "(0300) 123 4567"]) {
    assert.equal(normalisePkPhone(n), "923001234567", n);
  }
});

test("landline numbers with area codes are accepted", () => {
  assert.equal(normalisePkPhone("042-35761234"), "924235761234");
});

test("rejects numbers that do not fit instead of guessing", () => {
  for (const n of ["", "abc", "12345", "0300123", "+1 415 555 0100", "0300 12345678901"]) {
    assert.equal(normalisePkPhone(n), null, n);
  }
});

test("formats for display", () => {
  assert.equal(formatPhone("923001234567"), "+92 300 1234567");
});
