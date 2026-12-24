import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { assessCase, rankCases } from "@/lib/assessment/index.ts";
import { CATEGORY_LABEL, toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { PriorityBadge } from "@/app/components/AssessmentView";
import SignOutButton from "./SignOutButton";

export default function LawyerPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Cases by priority</h1>
        <SignOutButton />
      </div>
      <Suspense fallback={<p className="mt-6 text-slate-500">Loading cases…</p>}>
        <CaseList />
      </Suspense>
    </main>
  );
}

async function CaseList() {
  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = auth.user
    ? await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle()
    : { data: null };

  if (profile?.role !== "lawyer") {
    return (
      <p className="mt-6">
        This page is for lawyers. <Link href="/login" className="underline">Sign in</Link>
      </p>
    );
  }

  const { data: rows, error } = await supabase.from("cases").select("*").returns<CaseRow[]>();
  if (error) return <p className="mt-6 text-red-700">Could not load cases: {error.message}</p>;

  const today = todayInPakistan();
  const ranked = rankCases(
    (rows ?? []).map((row) => ({ id: row.id, assessment: assessCase(toCaseFacts(row), today), data: row })),
  );

  if (ranked.length === 0) return <p className="mt-6 text-slate-500">No cases yet.</p>;

  return (
    <table className="mt-6 w-full text-left">
      <thead className="border-b text-sm text-slate-500">
        <tr>
          <th className="py-2">Priority</th>
          <th>Person</th>
          <th>Category</th>
          <th>Days held</th>
          <th>Missing</th>
        </tr>
      </thead>
      <tbody>
        {ranked.map(({ id, assessment, data }) => (
          <tr key={id} className="border-b">
            <td className="py-2"><PriorityBadge assessment={assessment} /></td>
            <td>
              <Link href={`/case/${id}`} className="text-emerald-700 underline">{data!.person_name}</Link>
            </td>
            <td>{CATEGORY_LABEL[assessment.category]}</td>
            <td>{assessment.daysInCustody ?? "?"}</td>
            <td>{assessment.missing.length}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
