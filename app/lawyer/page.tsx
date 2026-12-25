import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { createServerSupabase } from "@/utils/supabase/server";
import { assessCase, rankCases } from "@/lib/assessment/index.ts";
import { isExtractionResult } from "@/lib/extraction.ts";
import { CATEGORY_LABEL, FIELD_LABEL, toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { Badge, Card, LinkButton, Notice, Page } from "@/app/components/ui";
import { PriorityBadge } from "@/app/components/AssessmentView";
import SignOutButton from "./SignOutButton";
import TakeCaseButton from "./TakeCaseButton";

const FILTERS = [
  ["all", "All"],
  ["urgent", "Urgent"],
  ["unassigned", "Unassigned"],
  ["mine", "Mine"],
  ["incomplete", "Missing information"],
] as const;

export const metadata: Metadata = { title: "Cases by urgency" };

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

  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = auth.user
    ? await supabase.from("profiles").select("role, phone").eq("id", auth.user.id).maybeSingle()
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

  // One-line AI summaries of the allegation, where a FIR has been read.
  const { data: firDocs } = await supabase.from("documents").select("case_id, extracted").eq("kind", "fir").eq("extraction_status", "done");
  const summaries = new Map<string, string>();
  for (const d of firDocs ?? []) {
    if (isExtractionResult(d.extracted) && d.extracted.fir.allegationSummary) summaries.set(d.case_id as string, d.extracted.fir.allegationSummary);
  }

  const lawyerId = auth.user.id;
  const hasPhone = Boolean(profile.phone);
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

  const statusOf = (c: (typeof all)[number]) =>
    mine(c)
      ? { tone: "blue" as const, text: "Mine" }
      : c.data!.assigned_lawyer
        ? { tone: "neutral" as const, text: "Taken by another lawyer" }
        : { tone: "amber" as const, text: "Waiting for a lawyer" };

  return (
    <>
      {!hasPhone && (
        <div className="mt-4">
          <Notice tone="amber">
            To take a case, first add your name and phone number so families can reach you.{" "}
            <Link href="/lawyer/profile" className="font-semibold underline">Set up my profile</Link>
          </Notice>
        </div>
      )}

      {counts.unassigned > 0 && (
        <Card className="mt-4 border-sky-200 bg-sky-50 !p-4">
          <h2 className="font-semibold">How to take a case</h2>
          <ol className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
            <li><strong>1. Review.</strong> Open a case from the list: you see the FIR beside the facts, and what to check.</li>
            <li><strong>2. Take it.</strong> Press &quot;Take case&quot;. The family is told a lawyer has accepted.</li>
            <li><strong>3. Contact them.</strong> You then see their phone number and can call, WhatsApp or message them.</li>
          </ol>
        </Card>
      )}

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
        <>
          {/* Phones: one card per case, with the action visible. */}
          <ul className="mt-4 flex flex-col gap-3 md:hidden">
            {shown.map((c) => {
              const { id, assessment, data } = c;
              const st = statusOf(c);
              return (
                <li key={id}>
                  <Card className="!p-4">
                    <div className="flex items-start justify-between gap-2">
                      <PriorityBadge assessment={assessment} />
                      <Badge tone={st.tone}>{st.text}</Badge>
                    </div>
                    <Link href={`/case/${id}`} className="mt-2 block font-semibold text-brand" dir="auto">{data!.person_name}</Link>
                    {data!.police_station && <p className="text-xs text-muted" dir="auto">{data!.police_station}</p>}
                    <p className="mt-1 text-sm">{CATEGORY_LABEL[assessment.category]} · {assessment.daysInCustody === null ? "days held unknown" : `${assessment.daysInCustody} ${assessment.daysInCustody === 1 ? "day" : "days"} held`}</p>
                    {summaries.get(id) && <p className="mt-1 line-clamp-2 text-xs italic text-muted">{summaries.get(id)}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <LinkButton href={`/case/${id}`} variant="secondary" className="!px-3 !py-1.5 !text-sm">
                        {mine(c) ? "Open" : "Review"}
                      </LinkButton>
                      {unassigned(c) && <TakeCaseButton caseId={id} lawyerId={lawyerId} hasPhone={hasPhone} />}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          {/* Wider screens: a table. */}
          <div tabIndex={0} role="region" aria-label="Cases" className="mt-4 hidden overflow-x-auto rounded-xl border border-line bg-white shadow-sm md:block">
            <table className="w-full text-left text-sm [&_td]:px-3 [&_th]:px-3 [&_th]:py-3 [&_th]:font-semibold">
              <thead className="border-b border-line bg-stone-50 text-muted">
                <tr>
                  <th className="px-4 py-3">Priority</th>
                  <th>Person</th>
                  <th>Bail position</th>
                  <th>Days held</th>
                  <th>Status</th>
                  <th>Missing</th>
                  <th className="pr-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const { id, assessment, data } = c;
                  const st = statusOf(c);
                  return (
                    <tr key={id} className="border-b border-line align-top last:border-0 hover:bg-brand-soft/40">
                      <td className="px-4 py-3"><PriorityBadge assessment={assessment} /></td>
                      <td className="py-3">
                        <Link href={`/case/${id}`} className="font-semibold text-brand hover:underline" dir="auto">{data!.person_name}</Link>
                        {data!.police_station && <p className="text-xs text-muted" dir="auto">{data!.police_station}</p>}
                        {summaries.get(id) && (
                          <p className="mt-0.5 line-clamp-2 max-w-xs text-xs italic text-muted" title="AI summary of the allegation. Not a finding.">
                            {summaries.get(id)}
                          </p>
                        )}
                      </td>
                      <td className="py-3">{CATEGORY_LABEL[assessment.category]}</td>
                      <td className="py-3">{assessment.daysInCustody ?? "?"}</td>
                      <td className="py-3"><Badge tone={st.tone}>{st.text}</Badge></td>
                      <td className="py-3" title={assessment.missing.map((f) => FIELD_LABEL[f]).join(", ")}>
                        {assessment.missing.length > 0 ? assessment.missing.length : "–"}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <LinkButton href={`/case/${id}`} variant="secondary" className="!px-3 !py-1.5 !text-sm">
                            {mine(c) ? "Open" : "Review"}
                          </LinkButton>
                          {unassigned(c) && <TakeCaseButton caseId={id} lawyerId={lawyerId} hasPhone={hasPhone} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
