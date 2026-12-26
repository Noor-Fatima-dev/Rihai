import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { generateJsonDetailed } from "@/lib/gemini";
import {
  EXTRACTION_PROMPT,
  PROMPT_VERSION,
  RESPONSE_SCHEMA,
  isExtractionResult,
  mergeReadings,
  parseReading,
  type ExtractionResult,
  type FirReading,
} from "@/lib/extraction";

export const maxDuration = 120;

const MAX_BYTES = 10 * 1024 * 1024;
/** Each reading is two model calls; this caps cost and abuse per person. */
const MAX_READINGS_PER_HOUR = 6;
// Two independent readings of the same page: different sampling temperatures.
const PASS_TEMPERATURES = [0, 0.4];
const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

function json(body: object, status = 200) {
  return Response.json(body, { status });
}

/**
 * Read one FIR with Gemini, twice, and compare. Runs as the signed-in user, so
 * database rules decide which documents they may touch. Requires the family's
 * consent to AI reading.
 */
export async function POST(request: Request) {
  const started = performance.now();
  const { documentId } = (await request.json().catch(() => ({}))) as { documentId?: string };
  if (!documentId || typeof documentId !== "string") return json({ error: "documentId is required" }, 400);

  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "Not signed in" }, 401);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, case_id, storage_path, kind, extraction_status, extracted, created_by")
    .eq("id", documentId)
    .maybeSingle();
  // Only the family member who uploaded the file may start a reading.
  if (!doc || doc.created_by !== auth.user.id) return json({ error: "Document not found" }, 404);
  if (doc.kind !== "fir") return json({ error: "Only FIR documents can be read" }, 400);
  if (doc.extraction_status === "done" && isExtractionResult(doc.extracted)) {
    return json({ status: "done", result: doc.extracted });
  }

  const { data: theCase } = await supabase
    .from("cases")
    .select("consent_ai_at, person_name")
    .eq("id", doc.case_id)
    .maybeSingle();
  if (!theCase?.consent_ai_at) {
    await supabase.from("documents").update({ extraction_status: "skipped" }).eq("id", doc.id);
    return json({ error: "No consent to AI reading for this case" }, 403);
  }

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("created_by", auth.user.id)
    .gte("extracted_at", since);
  if ((count ?? 0) >= MAX_READINGS_PER_HOUR) {
    return json({ error: "Too many readings in the last hour. Please try again later or enter the details by hand." }, 429);
  }

  await supabase.from("documents").update({ extraction_status: "processing", extraction_error: null }).eq("id", doc.id);

  try {
    const { data: file, error: dlError } = await supabase.storage.from("case-documents").download(doc.storage_path);
    if (dlError || !file) throw new Error("Could not open the uploaded file.");
    if (file.size > MAX_BYTES) throw new Error("The file is too large (limit 10 MB).");
    const ext = doc.storage_path.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = MIME[ext] ?? (file.type || "");
    if (!Object.values(MIME).includes(mimeType)) throw new Error("Unsupported file type. Use a photo or PDF.");
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

    // Two independent readings, in parallel.
    const settled = await Promise.allSettled(
      PASS_TEMPERATURES.map(async (temperature) => {
        const out = await generateJsonDetailed({ prompt: EXTRACTION_PROMPT, schema: RESPONSE_SCHEMA, mimeType, base64, temperature });
        return { ...parseReading(out.text, theCase.person_name), model: out.model };
      }),
    );
    const ok = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
    const passErrors = settled.flatMap((s) => (s.status === "rejected" ? [s.reason instanceof Error ? s.reason.message : String(s.reason)] : []));
    if (passErrors.length > 0) console.error("[extract] reading failed:", passErrors);
    if (ok.length === 0) {
      const first = settled.find((s) => s.status === "rejected") as PromiseRejectedResult | undefined;
      throw new Error(first?.reason instanceof Error ? first.reason.message : "Reading failed");
    }

    const merged = mergeReadings(ok[0].reading as FirReading, ok[1]?.reading ?? null);
    const result: ExtractionResult = {
      version: 2,
      ...merged,
      trace: {
        model: [...new Set(ok.map((o) => o.model))].join(" + "),
        promptVersion: PROMPT_VERSION,
        passesRequested: PASS_TEMPERATURES.length,
        passesSucceeded: ok.length,
        durationMs: Math.round(performance.now() - started),
        summaryRejected: ok.map((o) => o.summaryRejected).find(Boolean),
        passErrors: passErrors.length > 0 ? passErrors : undefined,
      },
    };

    await supabase
      .from("documents")
      .update({
        extracted: result,
        extraction_status: "done",
        extraction_model: result.trace.model,
        extracted_at: new Date().toISOString(),
      })
      .eq("id", doc.id);
    return json({ status: "done", result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Reading failed";
    await supabase.from("documents").update({ extraction_status: "failed", extraction_error: message }).eq("id", doc.id);
    return json({ error: message }, 502);
  }
}
