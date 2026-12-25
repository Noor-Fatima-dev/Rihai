import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { assessCase } from "@/lib/assessment/index.ts";
import { toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import AssessmentView from "@/app/components/AssessmentView";

export default function CasePage({ params }: PageProps<"/case/[id]">) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10">
      <Link href="/" className="text-sm text-slate-500">
        ← Home
      </Link>
      <Suspense fallback={<p className="mt-6 text-slate-500">Loading case…</p>}>
        <CaseDetails params={params} />
      </Suspense>
    </main>
  );
}

async function CaseDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createClient(await cookies());

  // Row-level security returns nothing if this user may not see the case.
  const { data: row } = await supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>();
  if (!row) notFound();

  const { data: docs } = await supabase
    .from("documents")
    .select("id, kind, storage_path")
    .eq("case_id", id)
    .order("created_at");

  const files = await Promise.all(
    (docs ?? []).map(async (d) => {
      const { data } = await supabase.storage
        .from("case-documents")
        .createSignedUrl(d.storage_path, 60 * 10);
      return { id: d.id as string, kind: d.kind as string, url: data?.signedUrl ?? null };
    }),
  );

  const assessment = assessCase(toCaseFacts(row), todayInPakistan());

  return (
    <div className="mt-2 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{row.person_name}</h1>
        <p className="text-slate-600">
          {[row.police_station, row.sections.join(", ")].filter(Boolean).join(" · ") ||
            "No police station or sections yet"}
        </p>
        <p className="mt-1 text-sm text-slate-500">Status: {row.status}</p>
      </div>

      {row.status === "uploaded" && row.consent_ai_at && !row.assigned_lawyer && files.some((f) => f.kind === "fir") && (
        <Link href={`/case/${id}/review`} className="rounded bg-emerald-700 px-4 py-3 text-center font-medium text-white">
          Check what the FIR says
        </Link>
      )}

      <AssessmentView assessment={assessment} />

      {files.length > 0 && (
        <section>
          <h2 className="font-semibold">Documents</h2>
          <ul className="list-disc pl-5">
            {files.map((f) => (
              <li key={f.id}>
                {f.url ? (
                  <a href={f.url} target="_blank" rel="noreferrer" className="text-emerald-700 underline">
                    {f.kind === "fir" ? "FIR" : f.kind}
                  </a>
                ) : (
                  `${f.kind} (could not open)`
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
