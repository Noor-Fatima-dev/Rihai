import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { generateJson } from "@/lib/gemini";
import { todayInPakistan } from "@/lib/cases";
import { INTERVIEW_QUESTIONS, MAX_BATCH } from "@/lib/interview";
import { STRINGS } from "@/lib/i18n/strings";
import { voiceLimited } from "@/lib/voice-limit";
import { BATCH_SCHEMA, buildBatchPrompt, interpretBatch, parseBatchReply, type BatchQuestion } from "@/lib/voice";

export const maxDuration = 60;

const MAX_BYTES = 2_000_000; // about 60 s of 16 kHz mono

const json = (body: object, status = 200) => Response.json(body, { status });

/**
 * Several spoken answers in one recording. The client sends only which
 * questions were asked (by id); the wording and the allowed answers come from
 * our own list, never from the client. Needs the family's consent to AI, and
 * the audio is not stored. Every answer is checked in code before it is returned.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  const caseId = form?.get("caseId");
  let ids: unknown;
  try {
    ids = JSON.parse(String(form?.get("ids") ?? "[]"));
  } catch {
    return json({ error: "Invalid ids" }, 400);
  }
  if (!(audio instanceof File) || typeof caseId !== "string" || !Array.isArray(ids) || ids.length === 0 || ids.length > MAX_BATCH) {
    return json({ error: "Missing or invalid fields" }, 400);
  }
  if (audio.size === 0 || audio.size > MAX_BYTES) return json({ error: "The recording is empty or too long" }, 400);

  const questions: BatchQuestion[] = [];
  for (const id of ids) {
    const spec = INTERVIEW_QUESTIONS.find((q) => q.id === id);
    if (!spec || questions.some((q) => q.id === spec.id)) return json({ error: "Unknown question" }, 400);
    questions.push({
      id: spec.id,
      kind: spec.kind,
      question: STRINGS.en[spec.labelKey],
      options: spec.options?.map((o) => o.value),
    });
  }

  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "Not signed in" }, 401);
  const { data: theCase } = await supabase.from("cases").select("created_by, consent_ai_at").eq("id", caseId).maybeSingle();
  if (!theCase || theCase.created_by !== auth.user.id) return json({ error: "Case not found" }, 404);
  if (!theCase.consent_ai_at) return json({ error: "No consent to AI for this case" }, 403);
  if (voiceLimited(auth.user.id)) return json({ error: "Too many voice answers. Please tap the answers instead." }, 429);

  const bytes = Buffer.from(await audio.arrayBuffer());
  if (bytes.subarray(0, 4).toString("ascii") !== "RIFF") return json({ error: "Audio must be WAV" }, 400);
  const today = todayInPakistan();

  try {
    const text = await generateJson({
      prompt: buildBatchPrompt(questions, today),
      schema: BATCH_SCHEMA,
      mimeType: "audio/wav",
      base64: bytes.toString("base64"),
      model: process.env.GEMINI_VOICE_MODEL || "gemini-3.5-flash-lite",
      thinkingLevel: null,
    });
    const reply = parseBatchReply(text);
    return json({ transcript: reply.transcript, language: reply.language, results: interpretBatch(questions, reply, today) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Could not understand the recording" }, 502);
  }
}
