import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildVoicePrompt,
  choiceVerdict,
  interpretAnswer,
  parseVoiceReply,
  transcriptAgrees,
  yesNoVerdict,
  type VoiceQuestion,
} from "./voice.ts";

const TODAY = "2026-12-26";
const tri: VoiceQuestion = { kind: "tri", question: "Is the person still in custody?" };
const bail: VoiceQuestion = { kind: "choice", question: "Has bail been decided?", options: ["none", "granted_surety_unpaid", "released"] };
const date: VoiceQuestion = { kind: "date", question: "Date of arrest" };
const age: VoiceQuestion = { kind: "number", question: "Age" };

describe("interpretAnswer", () => {
  test("yes/no are accepted, in any case", () => {
    assert.deepEqual(interpretAnswer(tri, "yes", TODAY), { ok: true, value: "yes" });
    assert.deepEqual(interpretAnswer(tri, " NO ", TODAY), { ok: true, value: "no" });
  });

  test("'don't know' becomes the empty value, which the form saves as unknown", () => {
    for (const q of [tri, bail, date, age]) assert.deepEqual(interpretAnswer(q, "dont_know", TODAY), { ok: true, value: "" });
  });

  test("unclear, empty and out-of-set answers are rejected, never guessed", () => {
    assert.deepEqual(interpretAnswer(tri, "unclear", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(tri, "", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(tri, "maybe", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(tri, "yes, he is", TODAY), { ok: false, reason: "unclear" });
  });

  test("a choice must be one of the options", () => {
    assert.deepEqual(interpretAnswer(bail, "released", TODAY), { ok: true, value: "released" });
    assert.deepEqual(interpretAnswer(bail, "granted", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(bail, "yes", TODAY), { ok: false, reason: "unclear" });
  });

  test("a date must be a real past date", () => {
    assert.deepEqual(interpretAnswer(date, "2026-10-05", TODAY), { ok: true, value: "2026-10-05" });
    assert.deepEqual(interpretAnswer(date, "2026-12-26", TODAY), { ok: true, value: "2026-12-26" });
    assert.deepEqual(interpretAnswer(date, "2026-12-27", TODAY), { ok: false, reason: "future" });
    assert.deepEqual(interpretAnswer(date, "2026-02-30", TODAY), { ok: false, reason: "bad_date" });
    assert.deepEqual(interpretAnswer(date, "5 October", TODAY), { ok: false, reason: "bad_date" });
    assert.deepEqual(interpretAnswer(date, "1850-01-01", TODAY), { ok: false, reason: "bad_date" });
  });

  test("an age must be a whole number from 0 to 120", () => {
    assert.deepEqual(interpretAnswer(age, "34", TODAY), { ok: true, value: "34" });
    assert.deepEqual(interpretAnswer(age, "0", TODAY), { ok: true, value: "0" });
    assert.deepEqual(interpretAnswer(age, "121", TODAY), { ok: false, reason: "range" });
    assert.deepEqual(interpretAnswer(age, "about 30", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(age, "-4", TODAY), { ok: false, reason: "unclear" });
    assert.deepEqual(interpretAnswer(age, "3.5", TODAY), { ok: false, reason: "unclear" });
  });
});

describe("buildVoicePrompt", () => {
  test("lists exactly the allowed answers", () => {
    const p = buildVoicePrompt(bail, TODAY);
    for (const o of ["none", "granted_surety_unpaid", "released", "dont_know", "unclear"]) assert.ok(p.includes(`"${o}"`), o);
    assert.ok(p.includes("Has bail been decided?"));
  });

  test("tells the model never to guess and to leave relative dates alone", () => {
    assert.match(buildVoicePrompt(tri, TODAY), /Never guess/);
    const d = buildVoicePrompt(date, TODAY);
    assert.ok(d.includes(TODAY));
    assert.match(d, /Do not work out dates/);
  });

  test("covers Urdu, Punjabi and English", () => {
    assert.match(buildVoicePrompt(tri, TODAY), /Urdu, Punjabi or English/);
  });
});

describe("parseVoiceReply", () => {
  test("parses and trims", () => {
    assert.deepEqual(parseVoiceReply(JSON.stringify({ transcript: " ہاں ", language: "Urdu", answer: "yes" })), {
      transcript: "ہاں",
      language: "Urdu",
      answer: "yes",
    });
  });
  test("wrong types become empty, never crash", () => {
    assert.deepEqual(parseVoiceReply(JSON.stringify({ transcript: 5, answer: null })), { transcript: "", language: "", answer: "" });
  });
  test("rejects non-JSON and non-objects", () => {
    for (const bad of ["nope", "[]", "null"]) assert.throws(() => parseVoiceReply(bad));
  });
});

describe("transcript word check (second reader, plain code)", () => {
  test("yes and no in Urdu, Punjabi and English", () => {
    for (const s of ["ہاں", "جی ہاں", "ہاں جی", "آہو", "yes", "Haan ji", "ji"]) assert.equal(yesNoVerdict(s), "yes", s);
    for (const s of ["نہیں", "جی نہیں", "نئیں", "no", "nahi", "نہیں نہیں"]) assert.equal(yesNoVerdict(s), "no", s);
  });

  test("'don't know' wins over 'no' (نہیں appears inside it)", () => {
    for (const s of ["معلوم نہیں", "پتا نہیں", "نہیں پتا", "pata nahi", "I don't know"]) assert.equal(yesNoVerdict(s), "dont_know", s);
  });

  test("an answer that is not yes or no is not accepted as one", () => {
    // "released on bail" said to "is the person still in custody?" is not an explicit yes or no.
    assert.equal(yesNoVerdict("ضمانت پر رہا ہو چکا ہے"), "none");
    assert.equal(yesNoVerdict(""), "none");
    assert.equal(yesNoVerdict("میرا نام فرحت ہے"), "none");
  });

  test("words are matched whole, not inside other words", () => {
    assert.equal(yesNoVerdict("economy"), "none"); // contains 'no' but is not the word
    assert.equal(yesNoVerdict("Jimmy"), "none");
  });

  test("bail choices", () => {
    const opts = ["none", "granted_surety_unpaid", "released"];
    assert.equal(choiceVerdict("ضمانت پر رہا ہو چکا ہے", opts), "released");
    assert.equal(choiceVerdict("منظور ہو گئی مگر ضمانتی کا انتظام نہیں ہوا", opts), "granted_surety_unpaid");
    assert.equal(choiceVerdict("ضمانت منظور نہیں ہوئی", opts), "none");
    assert.equal(choiceVerdict("پتا نہیں", opts), "dont_know");
    assert.equal(choiceVerdict("ہاں", opts), "none");
  });

  test("sex: female is not mistaken for male", () => {
    const opts = ["male", "female"];
    assert.equal(choiceVerdict("female", opts), "female");
    assert.equal(choiceVerdict("عورت", opts), "female");
    assert.equal(choiceVerdict("مرد", opts), "male");
    assert.equal(choiceVerdict("a man", opts), "male");
  });

  test("transcriptAgrees blocks an over-interpreted answer", () => {
    const custody: VoiceQuestion = { kind: "tri", question: "Is the person still in custody?" };
    assert.equal(transcriptAgrees(custody, "yes", "ضمانت پر رہا ہو چکا ہے"), false); // the case we saw
    assert.equal(transcriptAgrees(custody, "no", "جی نہیں"), true);
    assert.equal(transcriptAgrees(custody, "yes", "جی نہیں"), false); // model says yes, speaker said no
    assert.equal(transcriptAgrees(custody, "", "معلوم نہیں"), true);
    assert.equal(transcriptAgrees(custody, "", "ہاں"), false);
  });

  test("dates and numbers are not word-checked (the person confirms them)", () => {
    assert.equal(transcriptAgrees({ kind: "date", question: "d" }, "2026-10-05", "پانچ اکتوبر دو ہزار چھبیس"), true);
    assert.equal(transcriptAgrees({ kind: "number", question: "n" }, "34", "چونتیس"), true);
  });
});
