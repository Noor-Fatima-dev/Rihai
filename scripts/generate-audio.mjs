// Makes the spoken Urdu versions of the strings in lib/i18n/strings.ts (LISTEN_KEYS).
//
//   npm run audio            make any that are missing or whose text changed
//   npm run audio -- --force make all of them again
//
// Output: public/audio/ur/<key>.wav and public/audio/ur/manifest.json.
// A line is only regenerated when its text changes, so after a native speaker
// corrects one sentence, only that sentence is re-made.
//
// Needs GEMINI_API_KEY in .env.local. Note: sends the (fixed, non-personal)
// interface text to Google's Gemini text-to-speech. No user data is involved.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LISTEN_KEYS, STRINGS } from "../lib/i18n/strings.ts";

// --all makes a recording for every Urdu string, so audio mode can read every line (many requests).
const KEYS = process.argv.includes("--all") ? Object.keys(STRINGS.ur) : LISTEN_KEYS;

const MODEL = process.env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview";
const VOICE = process.env.GEMINI_TTS_VOICE || "Kore";
const STYLE = "Say slowly, clearly and calmly in Urdu: ";
const OUT = new URL("../public/audio/ur/", import.meta.url);
const force = process.argv.includes("--force");
// Pause between requests to stay under the free tier's per-minute limit.
const PAUSE_MS = Number(process.env.AUDIO_PAUSE_MS || 20_000);

function apiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const env = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  const m = /^GEMINI_API_KEY=(.*)$/m.exec(env);
  if (!m) throw new Error("GEMINI_API_KEY not found in .env.local");
  return m[1].trim();
}

const fileName = (key) => `${key.replaceAll(":", "_")}.wav`;
// The model is deliberately not part of the hash: a clip made by another model is kept unless its text changes (or --force).
const hashOf = (text) => createHash("sha1").update(`${VOICE}|${STYLE}|${text}`).digest("hex").slice(0, 12);

/** 24 kHz 16-bit mono PCM to 16 kHz (linear interpolation), then a WAV file. */
function pcm24kToWav16k(pcm) {
  const input = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
  const outLength = Math.floor((input.length * 2) / 3);
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * 1.5;
    const a = Math.floor(pos);
    const frac = pos - a;
    out[i] = Math.round(input[a] * (1 - frac) + (input[Math.min(a + 1, input.length - 1)] ?? 0) * frac);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + out.length * 2, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16000, 24);
  header.writeUInt32LE(32000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(out.length * 2, 40);
  return Buffer.concat([header, Buffer.from(out.buffer)]);
}

async function speak(text, key) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: STYLE + text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
        },
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (res.ok) {
      const data = await res.json();
      const part = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (part?.data) return Buffer.from(part.data, "base64");
      console.log(`  attempt ${attempt}: no audio returned (finish: ${data?.candidates?.[0]?.finishReason})`);
    } else {
      console.log(`  attempt ${attempt}: HTTP ${res.status}`);
    }
    // The free tier allows only a few speech requests a minute: wait it out.
    await new Promise((r) => setTimeout(r, 25_000 * attempt));
  }
  throw new Error("gave up");
}

mkdirSync(OUT, { recursive: true });
const manifestPath = new URL("manifest.json", OUT);
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const key = apiKey();
let made = 0;
let skipped = 0;
const failed = [];

for (const k of KEYS) {
  const text = STRINGS.ur[k];
  const hash = hashOf(text);
  const file = new URL(fileName(k), OUT);
  if (!force && manifest[k] === hash && existsSync(file)) {
    skipped++;
    continue;
  }
  if (made + failed.length > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
  process.stdout.write(`${k} ... `);
  try {
    const started = Date.now();
    const pcm = await speak(text, key);
    writeFileSync(file, pcm24kToWav16k(pcm));
    manifest[k] = hash;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    made++;
    console.log(`ok (${((Date.now() - started) / 1000).toFixed(0)}s, ${(pcm.length / 48000).toFixed(1)}s of audio)`);
  } catch (e) {
    failed.push(k);
    console.log(`FAILED: ${e.message}`);
  }
}

console.log(`\nmade ${made}, unchanged ${skipped}, failed ${failed.length}${failed.length ? ": " + failed.join(", ") : ""}`);
process.exit(failed.length ? 1 : 0);
