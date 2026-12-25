import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/utils/supabase/server";
import { assessCase } from "@/lib/assessment/index.ts";
import { toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { askableQuestions } from "@/lib/interview.ts";
import { Page } from "@/app/components/ui";
import { Steps } from "@/app/components/Steps";
import { T } from "@/app/components/I18n";
import InterviewClient from "./InterviewClient";

export const metadata: Metadata = { title: "Complete the case" };

export default function InterviewPage({ params }: PageProps<"/case/[id]/interview">) {
  return (
    <Page>
      <Steps current="details" />
      <h1 className="text-2xl font-bold">
        <T k="iv.title" />
      </h1>
      <Suspense
        fallback={
          <p className="mt-4 text-muted">
            <T k="common.loading" />
          </p>
        }
      >
        <Interview params={params} />
      </Suspense>
    </Page>
  );
}

async function Interview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: row } = await supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>();
  if (!row) notFound();
  // Once a lawyer has the case, details are changed by the lawyer.
  if (row.assigned_lawyer) redirect(`/case/${id}`);

  // The rules engine says what is missing; the interview asks only for that.
  const assessment = assessCase(toCaseFacts(row), todayInPakistan());
  const questions = askableQuestions(assessment.missing, row.fact_sources ?? {});
  if (questions.length === 0) redirect(`/case/${id}`);

  return (
    <>
      <InterviewClient caseId={id} questions={questions} sources={row.fact_sources ?? {}} canSpeak={Boolean(row.consent_ai_at)} />
      <p className="mt-6 text-sm">
        <Link href={`/case/${id}/details`} className="text-brand underline">
          <T k="iv.fullForm" />
        </Link>
      </p>
    </>
  );
}
