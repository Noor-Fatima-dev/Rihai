import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { createServerSupabase } from "@/utils/supabase/server";
import { assessCase, rankCases } from "@/lib/assessment/index.ts";
import { isExtractionResult } from "@/lib/extraction.ts";
import { CATEGORY_LABEL, FIELD_LABEL, toCaseFacts, todayInPakistan, type CaseRow } from "@/lib/cases.ts";
import { Badge, Card, LinkButton, Notice, Page } from "@/app/components/ui";
import Loader from "@/app/components/Loader";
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#9d7f2a]">Legal Aid Workspace</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl">Cases by urgency</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/lawyer/profile"
            className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-foreground shadow-xs transition hover:bg-brand-soft/60"
          >
            My profile
          </Link>
          <SignOutButton />
        </div>
      </div>
      <Suspense fallback={<Loader label="Loading cases…" />}>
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
        <p className="font-medium">This page is for lawyers.</p>
        <LinkButton href="/login" className="mt-4">Lawyer sign in</LinkButton>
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

      {/* Deep-green KPI summary bar */}
      <div className="mt-5 grid grid-cols-2 gap-3 rounded-[26px] bg-[#0f3529] p-4 text-[#f4f3ec] shadow-apple sm:grid-cols-4 sm:gap-4 sm:p-5">
        {[
          ["Active cases", counts.all, false],
          ["Urgent", counts.urgent, true],
          ["Waiting for a lawyer", counts.unassigned, false],
          ["Assigned to me", counts.mine, false],
        ].map(([label, n, accent]) => (
          <div key={String(label)} className="rounded-[18px] bg-white/8 px-4 py-3.5 backdrop-blur">
            <p className={`text-3xl font-bold tracking-tight sm:text-4xl ${accent ? "text-[#e8ca74]" : "text-[#f4f3ec]"}`}>
              {n}
            </p>
            <p className="mt-1 text-xs font-medium text-white/75 sm:text-sm">{label}</p>
          </div>
        ))}
      </div>

      {counts.unassigned > 0 && (
        <Card className="mt-4 bg-white/90 !p-4 sm:!p-5">
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            {[
              ["1. Review", "Open a case to see the FIR beside every confirmed fact and legal check."],
              ["2. Take it", "Press \"Take case\" to accept. The family is notified immediately."],
              ["3. Contact", "Their phone number opens for calls, WhatsApp, and messages."],
            ].map(([title, desc]) => (
              <div key={title} className="rounded-2xl bg-stone-50/80 p-3.5">
                <p className="font-bold text-foreground">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{desc}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Filter cases">
        {FILTERS.map(([key, label]) => (
          <Link
            key={key}
            href={key === "all" ? "/lawyer" : `/lawyer?f=${key}`}
            aria-current={filter === key ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition active:scale-[0.97] ${
              filter === key
                ? "border-[#0f3529] bg-[#0f3529] text-[#f4f3ec] shadow-xs"
                : "border-line/80 bg-white text-foreground hover:bg-brand-soft/60"
            }`}
          >
            {label} <span className={filter === key ? "text-[#e8ca74]" : "opacity-60"}>{counts[key]}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Card className="mt-4 text-center text-muted">No cases match this filter yet.</Card>
      ) : (
        <>
          {/* Phones: one rounded card per case */}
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
                    <Link href={`/case/${id}?view=lawyer`} className="mt-2.5 block text-lg font-bold text-brand" dir="auto">
                      {data!.person_name}
                    </Link>
                    {data!.police_station && <p className="text-xs text-muted" dir="auto">{data!.police_station}</p>}
                    <p className="mt-1.5 text-sm font-medium">
                      {CATEGORY_LABEL[assessment.category]} · {assessment.daysInCustody === null ? "days held unknown" : `${assessment.daysInCustody} ${assessment.daysInCustody === 1 ? "day" : "days"} held`}
                    </p>
                    {summaries.get(id) && <p className="mt-1.5 line-clamp-2 text-xs italic text-muted">{summaries.get(id)}</p>}
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                      <LinkButton href={`/case/${id}?view=lawyer`} variant="secondary" className="!px-4 !py-2 !text-sm">
                        {mine(c) ? "Open" : "Review"}
                      </LinkButton>
                      {unassigned(c) && <TakeCaseButton caseId={id} lawyerId={lawyerId} hasPhone={hasPhone} />}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>

          {/* Desktop: rounded elevated table */}
          <div tabIndex={0} role="region" aria-label="Cases" className="mt-4 hidden overflow-x-auto rounded-[24px] border border-line/70 bg-white shadow-apple md:block">
            <table className="w-full text-left text-sm [&_td]:px-4 [&_th]:px-4 [&_th]:py-3.5 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider">
              <thead className="border-b border-line/70 bg-stone-50/80 text-muted">
                <tr>
                  <th>Priority</th>
                  <th>Person</th>
                  <th>Bail position</th>
                  <th>Days held</th>
                  <th>Status</th>
                  <th>Missing</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const { id, assessment, data } = c;
                  const st = statusOf(c);
                  return (
                    <tr key={id} className="border-b border-line/60 align-top transition last:border-0 hover:bg-brand-soft/30">
                      <td className="py-4"><PriorityBadge assessment={assessment} /></td>
                      <td className="py-4">
                        <Link href={`/case/${id}?view=lawyer`} className="font-bold text-brand hover:underline" dir="auto">
                          {data!.person_name}
                        </Link>
                        {data!.police_station && <p className="mt-0.5 text-xs text-muted" dir="auto">{data!.police_station}</p>}
                        {summaries.get(id) && (
                          <p className="mt-1 line-clamp-2 max-w-xs text-xs italic text-muted" title="AI summary of the allegation. Not a finding.">
                            {summaries.get(id)}
                          </p>
                        )}
                      </td>
                      <td className="py-4 font-medium">{CATEGORY_LABEL[assessment.category]}</td>
                      <td className="py-4 font-semibold">{assessment.daysInCustody ?? "—"}</td>
                      <td className="py-4"><Badge tone={st.tone}>{st.text}</Badge></td>
                      <td className="py-4" title={assessment.missing.map((f) => FIELD_LABEL[f]).join(", ")}>
                        {assessment.missing.length > 0 ? (
                          <Badge tone="amber">{assessment.missing.length}</Badge>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="py-4">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <LinkButton href={`/case/${id}?view=lawyer`} variant="secondary" className="!px-4 !py-1.5 !text-sm">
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
