import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/utils/supabase/server";
import { isExtractionResult } from "@/lib/extraction.ts";
import { Page } from "@/app/components/ui";
import { Steps } from "@/app/components/Steps";
import { T } from "@/app/components/I18n";
import ReviewClient from "./ReviewClient";

export const metadata: Metadata = { title: "Check what we read" };

export default function ReviewPage({ params }: PageProps<"/case/[id]/review">) {
  return (
    <Page>
      <Steps current="check" />
      <h1 className="text-2xl font-bold"><T k="review.title" /></h1>
      <Suspense fallback={<p className="mt-6 text-muted"><T k="common.loading" /></p>}>
        <Review params={params} />
      </Suspense>
    </Page>
  );
}

async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();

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
      initialResult={doc.extraction_status === "done" && isExtractionResult(doc.extracted) ? doc.extracted : null}
      policeStation={row.police_station}
      sections={row.sections ?? []}
      factSources={row.fact_sources ?? {}}
    />
  );
}
