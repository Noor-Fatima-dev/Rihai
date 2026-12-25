import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatDateTime } from "./format.ts";

test("dates are shown the same way everywhere, in Pakistan time", () => {
  assert.equal(formatDate("2026-12-25T09:05:15Z"), "25 Dec 2026");
  assert.equal(formatDateTime("2026-12-25T09:05:15Z"), "25 Dec 2026, 14:05"); // UTC+5
});

test("a time late in the UTC day falls on the next day in Pakistan", () => {
  assert.equal(formatDate("2026-12-25T20:30:00Z"), "26 Dec 2026");
});

test("Urdu formatting does not throw", () => {
  assert.ok(formatDate("2026-12-25T09:05:15Z", "ur").length > 0);
});
