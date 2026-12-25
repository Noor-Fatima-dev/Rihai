import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "@/utils/supabase/server";
import type { CaseRow } from "@/lib/cases.ts";
import { Page } from "@/app/components/ui";
import { Steps } from "@/app/components/Steps";
import { T } from "@/app/components/I18n";
import DetailsForm from "./DetailsForm";

export const metadata: Metadata = { title: "A few questions" };

export default function DetailsPage({ params }: PageProps<"/case/[id]/details">) {
  return (
    <Page>
      <Steps current="details" />
      <h1 className="text-2xl font-bold">
        <T k="details.title" />
      </h1>
      <Suspense
        fallback={
          <p className="mt-4 text-muted">
            <T k="common.loading" />
          </p>
        }
      >
        <Details params={params} />
      </Suspense>
    </Page>
  );
}

async function Details({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: row } = await supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>();
  if (!row) notFound();
  // Once a lawyer has the case, details are changed by the lawyer.
  if (row.assigned_lawyer) redirect(`/case/${id}`);
  return (
    <div className="mt-4">
      <DetailsForm row={row} />
    </div>
  );
}
