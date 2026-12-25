import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import type { ExtractedFir } from "@/lib/extraction.ts";
import ReviewClient from "./ReviewClient";

export default function ReviewPage({ params }: PageProps<"/case/[id]/review">) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10">
      <Link href="/" className="text-sm text-slate-500">
        ← Home
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Check what we read</h1>
      <Suspense fallback={<p className="mt-6 text-slate-500">Loading…</p>}>
        <Review params={params} />
      </Suspense>
    </main>
  );
}

async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createClient(await cookies());

  const { data: row } = await supabase
    .from("cases")
    .select("id, police_station, sections, fact_sources, consent_ai_at, assigned_lawyer")
    .eq("id", id)
    .maybeSingle();
  if (!row) notFound();
  // Reading needs the family's consent, and edits stop once a lawyer is assigned.
  if (!row.consent_ai_at || row.assigned_lawyer) redirect(`/case/${id}`);

  const { data: doc } = await supabase
    .from("documents")
    .select("id, extracted, extraction_status")
    .eq("case_id", id)
    .eq("kind", "fir")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!doc) redirect(`/case/${id}`);

  return (
    <ReviewClient
      caseId={id}
      documentId={doc.id}
      initialExtracted={doc.extraction_status === "done" ? (doc.extracted as ExtractedFir) : null}
      policeStation={row.police_station}
      sections={row.sections ?? []}
      factSources={row.fact_sources ?? {}}
    />
  );
}
