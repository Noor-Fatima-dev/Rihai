import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { generateJson } from "@/lib/gemini";
import { todayInPakistan } from "@/lib/cases";
import {
  VOICE_SCHEMA,
  buildVoicePrompt,
  interpretAnswer,
  isVoiceKind,
  parseVoiceReply,
  transcriptAgrees,
  type VoiceQuestion,
} from "@/lib/voice";

export const maxDuration = 60;

const MAX_BYTES = 1_500_000; // about 45 s of 16 kHz mono
const MAX_PER_HOUR = 40;
// Best-effort limit kept in this server instance's memory (resets on restart).
const recent = new Map<string, number[]>();

function limited(userId: string): boolean {
  const now = Date.now();
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (hits.length >= MAX_PER_HOUR) return true;
  recent.set(userId, [...hits, now]);
  return false;
}

const json = (body: object, status = 200) => Response.json(body, { status });

/**
 * One spoken answer to one question. The audio goes to Gemini and is not
 * stored. Needs the family's consent to AI. The reply is validated against the
 * allowed answers before it is returned.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const caseId = form?.get("caseId");
  const kind = form?.get("kind");
  const question = form?.get("question");
  if (!(audio instanceof File) || typeof caseId !== "string" || !isVoiceKind(kind) || typeof question !== "string") {
    return json({ error: "Missing or invalid fields" }, 400);
  }
  if (audio.size === 0 || audio.size > MAX_BYTES) return json({ error: "The recording is empty or too long" }, 400);

  let options: string[] | undefined;
  try {
    const raw = JSON.parse(String(form?.get("options") ?? "[]"));
    if (Array.isArray(raw) && raw.every((o) => typeof o === "string")) options = raw.slice(0, 10);
  } catch {
    return json({ error: "Invalid options" }, 400);
  }
  const q: VoiceQuestion = { kind, question: question.slice(0, 200), options };

  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "Not signed in" }, 401);
  const { data: theCase } = await supabase.from("cases").select("created_by, consent_ai_at").eq("id", caseId).maybeSingle();
  if (!theCase || theCase.created_by !== auth.user.id) return json({ error: "Case not found" }, 404);
  if (!theCase.consent_ai_at) return json({ error: "No consent to AI for this case" }, 403);
  if (limited(auth.user.id)) return json({ error: "Too many voice answers. Please type instead." }, 429);

  const bytes = Buffer.from(await audio.arrayBuffer());
  if (bytes.subarray(0, 4).toString("ascii") !== "RIFF") return json({ error: "Audio must be WAV" }, 400);
  const today = todayInPakistan();

  try {
    const text = await generateJson({
      prompt: buildVoicePrompt(q, today),
      schema: VOICE_SCHEMA,
      mimeType: "audio/wav",
      base64: bytes.toString("base64"),
      model: process.env.GEMINI_VOICE_MODEL || "gemini-3.5-flash-lite",
      thinkingLevel: null,
    });
    const reply = parseVoiceReply(text);
    const result = interpretAnswer(q, reply.answer, today);
    // Second check, in plain code: the words must really say it.
    if (result.ok && !transcriptAgrees(q, result.value, reply.transcript)) {
      return json({ transcript: reply.transcript, language: reply.language, ok: false, reason: "unclear" });
    }
    return json({
      transcript: reply.transcript,
      language: reply.language,
      ...(result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason }),
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Could not understand the recording" }, 502);
  }
}
