import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import type { CaseRow } from "@/lib/cases.ts";
import { Page, Steps } from "@/app/components/ui";
import DetailsForm from "./DetailsForm";

export default function DetailsPage({ params }: PageProps<"/case/[id]/details">) {
  return (
    <Page>
      <Steps current="Details" />
      <h1 className="text-2xl font-bold">A few questions</h1>
      <p className="mt-1 mb-6 text-muted">
        The FIR does not say these things, so we need to ask. If you are not sure, choose
        &quot;Don&apos;t know&quot;. A wrong answer is worse than no answer.
      </p>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Details params={params} />
      </Suspense>
    </Page>
  );
}

async function Details({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createClient(await cookies());
  const { data: row } = await supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>();
  if (!row) notFound();
  // Once a lawyer has the case, details are changed by the lawyer.
  if (row.assigned_lawyer) redirect(`/case/${id}`);
  return <DetailsForm row={row} />;
}
