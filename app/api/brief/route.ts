import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { generateJson } from "@/lib/gemini";
import { assessCase, FIELD_LABEL } from "@/lib/assessment/index";
import { toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases";
import { isExtractionResult } from "@/lib/extraction";
import { NARRATIVE_SCHEMA, buildBriefFacts, buildNarrativePrompt, checkNarrative, renderBrief } from "@/lib/brief";
import { voiceLimited } from "@/lib/voice-limit";

export const maxDuration = 60;

const json = (body: object, status = 200) => Response.json(body, { status });

/**
 * Generate a case brief for a case the signed-in lawyer has taken.
 * The brief is built from a fixed template and the confirmed facts. An AI
 * writes one paragraph, which is kept only if it passes the grounding checks;
 * otherwise the template-only brief is saved. Either way it is a draft that
 * the lawyer must approve.
 */
export async function POST(request: Request) {
  const { caseId } = (await request.json().catch(() => ({}))) as { caseId?: string };
  if (!caseId || typeof caseId !== "string") return json({ error: "caseId is required" }, 400);

  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "Not signed in" }, 401);
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
  if (profile?.role !== "lawyer") return json({ error: "Only lawyers can prepare a case brief" }, 403);

  const { data: row } = await supabase.from("cases").select("*").eq("id", caseId).maybeSingle<CaseRow>();
  if (!row) return json({ error: "Case not found" }, 404);
  if (row.assigned_lawyer !== auth.user.id) return json({ error: "Take the case first" }, 403);
  if (voiceLimited(`brief:${auth.user.id}`, 20)) return json({ error: "Too many briefs in the last hour" }, 429);

  // The one-line summary of the allegation, if the FIR was read.
  const { data: docs } = await supabase.from("documents").select("extracted").eq("case_id", caseId).eq("kind", "fir");
  const read = (docs ?? []).map((d) => d.extracted).find(isExtractionResult);
  const summary = read?.fir.allegationSummary ?? "";

  const assessment = assessCase(toCaseFacts(row), todayInPakistan());
  const facts = buildBriefFacts(row, assessment, summary, assessment.missing.map((f) => FIELD_LABEL[f]));

  let narrative: string | null = null;
  let grounding = "Template only: no AI paragraph was used.";
  let source: "template" | "ai_assisted" = "template";
  try {
    const text = await generateJson({ prompt: buildNarrativePrompt(facts), schema: NARRATIVE_SCHEMA });
    const parsed = JSON.parse(text) as { narrative?: unknown };
    const check = checkNarrative(parsed.narrative, facts);
    if (check.ok) {
      narrative = check.text;
      source = "ai_assisted";
      grounding = "The AI paragraph passed every check: numbers match the facts, no law is cited, nothing asserts guilt or predicts an outcome.";
    } else {
      grounding = `The AI paragraph was rejected (${check.reason}), so this is the template-only brief.`;
    }
  } catch {
    grounding = "The AI was not available, so this is the template-only brief.";
  }

  const content = renderBrief(facts, narrative, new Date().toISOString());
  const { data: draft, error } = await supabase
    .from("drafts")
    .insert({ case_id: caseId, content, source, grounding })
    .select("id, content, source, grounding, approved_by, approved_at, created_at")
    .single();
  if (error) {
    const hint = /permission|policy|column|does not exist/i.test(error.message) ? " The latest database migration may not have been run yet." : "";
    return json({ error: `Could not save the brief: ${error.message}.${hint}` }, 500);
  }
  return json({ draft });
}
