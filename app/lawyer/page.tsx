import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { assessCase, rankCases } from "@/lib/assessment/index.ts";
import { CATEGORY_LABEL, STATUS_LABEL, toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { Badge, Card, LinkButton, Page } from "@/app/components/ui";
import { PriorityBadge } from "@/app/components/AssessmentView";
import SignOutButton from "./SignOutButton";

const FILTERS = [
  ["all", "All"],
  ["urgent", "Urgent"],
  ["unassigned", "Unassigned"],
  ["mine", "Mine"],
  ["incomplete", "Missing information"],
] as const;

export default function LawyerPage({ searchParams }: PageProps<"/lawyer">) {
  return (
    <Page wide>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Cases by urgency</h1>
        <div className="flex items-center gap-4">
          <Link href="/lawyer/profile" className="text-sm text-muted underline">My profile</Link>
          <SignOutButton />
        </div>
      </div>
      <Suspense fallback={<p className="mt-6 text-muted">Loading cases…</p>}>
        <CaseList searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function CaseList({ searchParams }: { searchParams: Promise<{ f?: string | string[] }> }) {
  const raw = (await searchParams).f;
  const filter = FILTERS.some(([k]) => k === raw) ? (raw as string) : "all";

  const supabase = createClient(await cookies());
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = auth.user
    ? await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle()
    : { data: null };

  if (!auth.user || profile?.role !== "lawyer") {
    return (
      <Card className="mt-6">
        <p>This page is for lawyers.</p>
        <LinkButton href="/login" className="mt-3">Lawyer sign in</LinkButton>
      </Card>
    );
  }

  const { data: rows, error } = await supabase.from("cases").select("*").returns<CaseRow[]>();
  if (error) return <p className="mt-6 text-red-700">Could not load cases: {error.message}</p>;

  const today = todayInPakistan();
  const all = rankCases(
    (rows ?? []).map((row) => ({ id: row.id, assessment: assessCase(toCaseFacts(row), today), data: row })),
  );
  // Cases this tool cannot help with (trial over, released) stay out of the working list.
  const active = all.filter((c) => c.assessment.category !== "NOT_APPLICABLE");

  const mine = (c: (typeof all)[number]) => c.data!.assigned_lawyer === auth.user!.id;
  const unassigned = (c: (typeof all)[number]) => c.data!.assigned_lawyer === null;
  const counts = {
    all: active.length,
    urgent: active.filter((c) => c.assessment.priority.level === "URGENT").length,
    unassigned: active.filter(unassigned).length,
    mine: active.filter(mine).length,
    incomplete: active.filter((c) => c.assessment.missing.length > 0).length,
  };
  const shown = active.filter((c) =>
    filter === "urgent" ? c.assessment.priority.level === "URGENT"
    : filter === "unassigned" ? unassigned(c)
    : filter === "mine" ? mine(c)
    : filter === "incomplete" ? c.assessment.missing.length > 0
    : true,
  );

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Active cases", counts.all],
          ["Urgent", counts.urgent],
          ["Waiting for a lawyer", counts.unassigned],
          ["Assigned to me", counts.mine],
        ].map(([label, n]) => (
          <Card key={label} className="!p-4">
            <p className="text-3xl font-bold text-brand">{n}</p>
            <p className="text-sm text-muted">{label}</p>
          </Card>
        ))}
      </div>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Filter cases">
        {FILTERS.map(([key, label]) => (
          <Link
            key={key}
            href={key === "all" ? "/lawyer" : `/lawyer?f=${key}`}
            aria-current={filter === key ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              filter === key ? "border-brand bg-brand text-white" : "border-line bg-white hover:bg-brand-soft"
            }`}
          >
            {label} <span className="opacity-70">{counts[key]}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Card className="mt-4 text-center text-muted">No cases here yet.</Card>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-line bg-stone-50 text-muted">
              <tr>
                <th className="px-4 py-3">Priority</th>
                <th>Person</th>
                <th>Bail position</th>
                <th>Days held</th>
                <th>Status</th>
                <th className="pr-4">Missing</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ id, assessment, data }) => (
                <tr key={id} className="border-b border-line last:border-0 hover:bg-brand-soft/40">
                  <td className="px-4 py-3"><PriorityBadge assessment={assessment} /></td>
                  <td>
                    <Link href={`/case/${id}`} className="font-semibold text-brand hover:underline" dir="auto">
                      {data!.person_name}
                    </Link>
                    {data!.police_station && <p className="text-xs text-muted" dir="auto">{data!.police_station}</p>}
                  </td>
                  <td>{CATEGORY_LABEL[assessment.category]}</td>
                  <td>{assessment.daysInCustody ?? "?"}</td>
                  <td>
                    <Badge tone={data!.assigned_lawyer ? "blue" : "amber"}>
                      {mine({ id, assessment, data }) ? "Mine" : STATUS_LABEL[data!.status] ?? data!.status}
                    </Badge>
                  </td>
                  <td className="pr-4">{assessment.missing.length > 0 ? assessment.missing.length : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
