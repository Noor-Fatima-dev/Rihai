import type { Assessment } from "@/lib/assessment/index.ts";
import {
  ACTIVITY_LABEL,
  CATEGORY_LABEL,
  SOURCE_LABEL,
  STATUS_LABEL,
  type CaseRow,
  type ContactRow,
  type MessageRow,
} from "@/lib/cases.ts";
import { formatDateTime } from "@/lib/format.ts";
import { FIELD_KEYS, agreementCounts, type ExtractionResult } from "@/lib/extraction.ts";
import { Badge, Card, LinkButton, Notice, Page } from "@/app/components/ui";
import { PriorityBadge } from "@/app/components/AssessmentView";
import ContactCard from "@/app/components/ContactCard";
import MessageThread from "@/app/components/MessageThread";
import ViewLogger from "@/app/components/ViewLogger";
import LawyerActions from "./LawyerActions";
import BriefPanel, { type DraftRow } from "./BriefPanel";

interface Props {
  row: CaseRow;
  assessment: Assessment;
  files: { id: string; kind: string; isPdf: boolean; url: string | null }[];
  activity: { id: number; user_id: string | null; action: string; created_at: string }[];
  lawyerId: string;
  lawyerHasPhone: boolean;
  contact: ContactRow | null;
  messages: MessageRow[];
  ai: ExtractionResult | null;
  draft: DraftRow | null;
}

const yn = (v: boolean | null) => (v === null ? null : v ? "Yes" : "No");
const BAIL: Record<string, string> = {
  none: "No bail granted",
  granted_surety_unpaid: "Granted, surety not arranged",
  released: "Released on bail",
};

export default function LawyerView({ row, assessment, files, activity, lawyerId, lawyerHasPhone, contact, messages, ai, draft }: Props) {
  const facts: [label: string, key: string, value: string | null][] = [
    ["Police station", "police_station", row.police_station],
    ["Sections", "sections", row.sections.length ? row.sections.join(", ") : null],
    ["Arrest date", "arrest_date", row.arrest_date],
    ["In custody", "in_custody", yn(row.in_custody)],
    ["Bail", "bail_status", row.bail_status ? BAIL[row.bail_status] : null],
    ["Trial ended", "trial_concluded", yn(row.trial_concluded)],
    ["Sex", "sex", row.sex ? (row.sex === "male" ? "Male" : "Female") : null],
    ["Age", "age", row.age === null ? null : String(row.age)],
    ["Sick or infirm", "sick_or_infirm", yn(row.sick_or_infirm)],
    ["Has a lawyer", "has_lawyer", yn(row.has_lawyer)],
    ["Delay caused by accused", "delay_caused_by_accused", yn(row.delay_caused_by_accused)],
  ];
  const fir = files.find((f) => f.kind === "fir");
  const mine = row.assigned_lawyer === lawyerId;

  return (
    <Page wide>
      <ViewLogger caseId={row.id} mine={mine} />
      <LinkButton href="/lawyer" variant="ghost" className="!px-0">
        ← All cases
      </LinkButton>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold" dir="auto">{row.person_name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PriorityBadge assessment={assessment} />
            <Badge tone="blue">{STATUS_LABEL[row.status] ?? row.status}</Badge>
            <span className="text-sm text-muted">{CATEGORY_LABEL[assessment.category]}</span>
          </div>
        </div>
        {row.assigned_lawyer !== null && (
          <LawyerActions
            caseId={row.id}
            lawyerId={lawyerId}
            unassigned={false}
            mine={mine}
            status={row.status}
            hasPhone={lawyerHasPhone}
          />
        )}
      </div>

      {row.assigned_lawyer === null && (
        <Card className="mt-4 border-amber-300 bg-amber-50">
          <h2 className="font-semibold">This case is waiting for a lawyer</h2>
          <p className="mt-1 text-sm">
            Review the FIR and the facts below. When you are ready, take the case: the family is told a lawyer
            has accepted, and you get their contact details and a message thread.
          </p>
          <div className="mt-3">
            <LawyerActions
              caseId={row.id}
              lawyerId={lawyerId}
              unassigned
              mine={false}
              status={row.status}
              hasPhone={lawyerHasPhone}
            />
          </div>
        </Card>
      )}

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">FIR</h2>
          {fir?.url ? (
            fir.isPdf ? (
              <a href={fir.url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-brand underline">
                Open the FIR (PDF)
              </a>
            ) : (
              <a href={fir.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fir.url} alt="The uploaded FIR" className="mt-3 max-h-[32rem] w-full rounded-lg border border-line object-contain" />
              </a>
            )
          ) : (
            <p className="mt-2 text-sm text-muted">No FIR was uploaded.</p>
          )}
          <p className="mt-2 text-xs text-muted">Link expires after 10 minutes. Reload to refresh.</p>
        </Card>

        <Card>
          <h2 className="font-semibold">Facts and where they came from</h2>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {facts.map(([label, key, value]) => (
                <tr key={key} className="border-b border-line last:border-0">
                  <td className="py-2 pr-3 text-muted">{label}</td>
                  <td className="py-2" dir="auto">
                    {value ?? <span className="text-stone-500">Unknown</span>}
                  </td>
                  <td className="py-2 text-right">
                    {value !== null && row.fact_sources[key] && (
                      <Badge tone={row.fact_sources[key] === "fir" ? "green" : "blue"}>
                        {SOURCE_LABEL[row.fact_sources[key]] ?? row.fact_sources[key]}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">
            &quot;FIR&quot; means read from the FIR by AI and confirmed by the family. Check it against the document.
          </p>
        </Card>
      </div>

      {mine ? (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          {contact ? <ContactCard contact={contact} /> : <Notice tone="amber">No contact details were saved for this case.</Notice>}
          <MessageThread caseId={row.id} messages={messages} asFamily={false} enabled />
        </div>
      ) : null}

      {mine && <BriefPanel caseId={row.id} lawyerId={lawyerId} draft={draft} />}

      {ai && (
        <Card className="mt-4 border-sky-200">
          <h2 className="font-semibold">How the AI read this FIR</h2>
          {ai.fir.allegationSummary ? (
            <p className="mt-2 text-lg">{ai.fir.allegationSummary}</p>
          ) : (
            <p className="mt-2 text-sm text-muted">
              No summary was produced
              {ai.trace.summaryRejected ? ` (rejected by our checks: ${ai.trace.summaryRejected})` : ""}.
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            AI summary of the allegation, not a finding. Read the FIR itself. The AI is told to leave names out, and a program rejects summaries with the person&apos;s name or a long number.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {FIELD_KEYS.map((k) => (
              <Badge key={k} tone={ai.agreement[k] === "agree" ? "green" : ai.agreement[k] === "disagree" ? "amber" : "neutral"}>
                {{ firNumber: "FIR no.", firDate: "FIR date", policeStation: "Station", district: "District", sections: "Sections" }[k]}:{" "}
                {ai.agreement[k] === "agree" ? "readings agreed" : ai.agreement[k] === "disagree" ? "readings differed" : "read once"}
              </Badge>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            {ai.trace.model} · prompt {ai.trace.promptVersion} · {ai.trace.passesSucceeded} independent
            reading{ai.trace.passesSucceeded === 1 ? "" : "s"} · {(() => { const c = agreementCounts(ai); return `${c.agreed} of ${c.total} fields matched`; })()} ·{" "}
            {(ai.trace.durationMs / 1000).toFixed(0)}s. A person confirmed the details before they were saved.
          </p>
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="font-semibold">Legal basis (reference check)</h2>
        <p className="mt-1 text-sm text-muted">
          What the rules engine relied on to reach &quot;{CATEGORY_LABEL[assessment.category]}&quot;. Every line comes from a
          curated table in the app, not from the AI, so you can check each one. <strong>No lawyer has reviewed these yet.</strong>
        </p>
        {assessment.legalBasis.length === 0 && assessment.offences.length === 0 ? (
          <p className="mt-3 text-sm">Nothing was applied: no bail category could be given from the information so far.</p>
        ) : (
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">Offences recognised</h3>
              <ul className="mt-1 flex flex-col gap-1.5 text-sm">
                {assessment.offences.length === 0 && <li className="text-muted">None of the sections matched the offence list.</li>}
                {assessment.offences.map((o) => (
                  <li key={o.section}>
                    <strong dir="ltr">{o.section}</strong>, {o.title}: {o.bailable ? "bailable" : "non-bailable"}, maximum {String(o.maxPunishment)}{" "}
                    {!o.reviewedByLawyer && <Badge tone="amber">unreviewed</Badge>}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold">Provisions applied</h3>
              <ul className="mt-1 flex flex-col gap-1.5 text-sm">
                {assessment.legalBasis.length === 0 && <li className="text-muted">No provision was applied.</li>}
                {assessment.legalBasis.map((r) => (
                  <li key={r.id}>
                    <strong>{r.citation}</strong>: {r.summary}{" "}
                    {!r.reviewedByLawyer && <Badge tone="amber">unreviewed</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Card>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Assessment</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {assessment.reasons.map((r) => (
              <li key={r.code}>{r.text}</li>
            ))}
          </ul>
          {assessment.daysInCustody !== null && (
            <p className="mt-2 text-sm text-muted">
              {assessment.daysInCustody} days in custody
              {assessment.statutoryLimitDays !== null && ` (statutory limit ${assessment.statutoryLimitDays} days)`}.
            </p>
          )}
          <details className="mt-3 text-sm text-muted">
            <summary className="cursor-pointer">How the priority was worked out</summary>
            <ul className="mt-1 list-disc pl-5">
              {assessment.priority.reasons.map((r) => (
                <li key={r.code}>{r.text}</li>
              ))}
            </ul>
          </details>
        </Card>

        <div className="flex flex-col gap-4">
          {assessment.lawyerChecks.length > 0 && (
            <Notice tone="amber">
              <h2 className="font-semibold">To check before relying on this</h2>
              <ul className="mt-1 list-disc pl-5">
                {assessment.lawyerChecks.map((c) => (
                  <li key={c.code}>{c.text}</li>
                ))}
              </ul>
            </Notice>
          )}
        </div>
      </div>

      {activity.length > 0 && (
        <Card className="mt-4">
          <h2 className="font-semibold">Activity</h2>
          <ul className="mt-2 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                <span>
                  {ACTIVITY_LABEL[a.action] ?? a.action}
                  <span className="text-muted"> · {a.user_id === row.assigned_lawyer ? "lawyer" : "family"}</span>
                </span>
                <span className="text-muted">{formatDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
