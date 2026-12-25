import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { generateJson, geminiModel } from "@/lib/gemini";
import { EXTRACTION_PROMPT, RESPONSE_SCHEMA, parseExtraction } from "@/lib/extraction";

export const maxDuration = 120;

const MAX_BYTES = 10 * 1024 * 1024;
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
 * Read one FIR with Gemini. Runs as the signed-in user, so database rules
 * decide which documents they may touch. Requires the family's AI consent.
 */
export async function POST(request: Request) {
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
  if (doc.extraction_status === "done" && doc.extracted) return json({ status: "done", extracted: doc.extracted });

  const { data: theCase } = await supabase
    .from("cases")
    .select("consent_ai_at")
    .eq("id", doc.case_id)
    .maybeSingle();
  if (!theCase?.consent_ai_at) {
    await supabase.from("documents").update({ extraction_status: "skipped" }).eq("id", doc.id);
    return json({ error: "No consent to AI reading for this case" }, 403);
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
    const text = await generateJson({ prompt: EXTRACTION_PROMPT, schema: RESPONSE_SCHEMA, mimeType, base64 });
    const extracted = parseExtraction(text);

    await supabase
      .from("documents")
      .update({
        extracted,
        extraction_status: "done",
        extraction_model: geminiModel(),
        extracted_at: new Date().toISOString(),
      })
      .eq("id", doc.id);
    return json({ status: "done", extracted });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Reading failed";
    await supabase.from("documents").update({ extraction_status: "failed", extraction_error: message }).eq("id", doc.id);
    return json({ error: message }, 502);
  }
}
