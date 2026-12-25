import type { Assessment } from "@/lib/assessment/index.ts";
import {
  ACTIVITY_LABEL,
  FAMILY_EXPLANATION,
  FIELD_LABEL,
  STATUS_STAGE,
  type CaseRow,
  type LawyerProfile,
  type MessageRow,
} from "@/lib/cases.ts";
import { formatPhone } from "@/lib/phone.ts";
import { Card, LinkButton, Notice, Page, Steps } from "@/app/components/ui";
import CopyCode from "@/app/components/CopyCode";
import MessageThread from "@/app/components/MessageThread";
import DeleteCase from "@/app/components/DeleteCase";

const STAGES = ["Submitted", "Details confirmed", "Lawyer assigned", "Action filed"];

interface Props {
  row: CaseRow;
  assessment: Assessment;
  files: { id: string; kind: string; url: string | null }[];
  activity: { id: number; action: string; created_at: string }[];
  lawyer: LawyerProfile | null;
  messages: MessageRow[];
  views: { id: number; action: string; created_at: string }[];
  summary: string;
}

export default function FamilyView({ row, assessment, files, activity, lawyer, messages, views, summary }: Props) {
  const stage = STATUS_STAGE[row.status] ?? 0;
  const locked = row.assigned_lawyer !== null;
  const fir = files.find((f) => f.kind === "fir");
  const unrecognised = assessment.category === "NEEDS_INFORMATION" && assessment.unknownSections.length > 0;

  return (
    <Page>
      <Steps current="Summary" />
      <h1 className="text-2xl font-bold" dir="auto">{row.person_name}</h1>
      {(row.police_station || row.sections.length > 0) && (
        <p className="flex flex-wrap gap-x-3 text-muted">
          {row.police_station && <span dir="auto">{row.police_station}</span>}
          {row.sections.length > 0 && <span dir="ltr">{row.sections.join(", ")}</span>}
        </p>
      )}

      {lawyer ? (
        <Card className="mt-5 border-emerald-300 bg-emerald-50">
          <h2 className="font-semibold text-emerald-900">A lawyer has taken your case</h2>
          <p className="mt-2" dir="auto">
            <strong>{lawyer.full_name ?? "A legal aid lawyer"}</strong>
            {lawyer.organisation && <span className="text-muted"> · {lawyer.organisation}</span>}
          </p>
          <p className="text-sm">
            They will contact you on the number you gave. You can also reach them
            {lawyer.phone ? " here:" : " by message below."}
          </p>
          {lawyer.phone && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-semibold">{formatPhone(lawyer.phone)}</span>
              <LinkButton href={`tel:+${lawyer.phone}`} variant="secondary">Call</LinkButton>
              <LinkButton href={`https://wa.me/${lawyer.phone}`} variant="secondary" target="_blank" rel="noreferrer">WhatsApp</LinkButton>
            </div>
          )}
        </Card>
      ) : (
        <Card className="mt-5 border-amber-200 bg-amber-50">
          <h2 className="font-semibold">Waiting for a lawyer</h2>
          <p className="mt-1 text-sm">
            No lawyer has taken the case yet. Lawyers see the most urgent cases first. Come back to
            this page with your case code to see when one accepts.
          </p>
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="font-semibold">Your case code</h2>
        <div className="mt-2"><CopyCode code={row.tracking_code} /></div>
        <p className="mt-2 text-sm text-muted">
          Keep this code and the phone number you gave. With both you can open this case again from
          any phone, under &quot;Open my case&quot;.
        </p>
      </Card>

      <Card className="mt-4">
        <h2 className="font-semibold">Where your case is</h2>
        <ol className="mt-4 grid grid-cols-4 gap-1 text-center text-xs sm:text-sm">
          {STAGES.map((label, i) => (
            <li key={label} className="flex flex-col items-center gap-1.5">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${
                  i <= stage ? "bg-brand text-white" : "border border-line text-muted"
                }`}
              >
                {i <= stage ? "✓" : i + 1}
              </span>
              <span className={i <= stage ? "font-medium" : "text-muted"}>{label}</span>
            </li>
          ))}
        </ol>
      </Card>

      {summary && (
        <Card className="mt-4 border-sky-200 bg-sky-50">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-900">What the FIR says, in one line</h2>
          <p className="mt-2 text-lg">{summary}</p>
          <p className="mt-2 text-xs text-muted">
            Written by AI and checked by a computer program for wording that implies guilt. It can still be
            wrong, so a lawyer will read the FIR itself. This describes an allegation, not a fact.
          </p>
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="font-semibold">What this means</h2>
        <p className="mt-2">
          {unrecognised
            ? "Some of the offence sections on the FIR are not in our list yet, so we cannot say anything about bail. A lawyer will look at them."
            : FAMILY_EXPLANATION[assessment.category]}
        </p>
        {assessment.daysInCustody !== null && (
          <p className="mt-2 text-muted">In custody for {assessment.daysInCustody} days, going by the arrest date given.</p>
        )}
        <p className="mt-3 text-sm text-muted">
          This is information, not a decision. It does not say anyone is guilty and cannot promise release.
        </p>
      </Card>

      {assessment.missing.length > 0 && assessment.category !== "NOT_APPLICABLE" && (
        <Card className="mt-4 border-amber-200 bg-amber-50">
          <h2 className="font-semibold">Details that would help the lawyer</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {assessment.missing.map((f) => (
              <li key={f}>{FIELD_LABEL[f]}</li>
            ))}
          </ul>
          {!locked && (
            <LinkButton href={`/case/${row.id}/details`} className="mt-4">
              Add details
            </LinkButton>
          )}
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="font-semibold">What happens next</h2>
        <ol className="mt-2 list-decimal pl-5 text-sm">
          <li>A legal aid lawyer reviews the case. The most urgent cases are seen first.</li>
          <li>The lawyer checks every detail, including what the computer read from the FIR.</li>
          <li>The lawyer may contact you for more information.</li>
        </ol>
        {!locked && (
          <p className="mt-3 text-sm text-muted">You can still add or correct details until a lawyer takes the case.</p>
        )}
      </Card>

      <div className="mt-4">
        <MessageThread caseId={row.id} messages={messages} asFamily enabled={locked} />
      </div>

      {activity.length > 0 && (
        <Card className="mt-4">
          <h2 className="font-semibold">History</h2>
          <ul className="mt-2 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                <span>{ACTIVITY_LABEL[a.action] ?? a.action}</span>
                <span className="text-muted">{new Date(a.created_at).toLocaleDateString("en-GB")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="mt-4">
        <h2 className="font-semibold">Who has looked at your case</h2>
        {views.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No lawyer has opened your case yet.</p>
        ) : (
          <ul className="mt-2 text-sm">
            {views.map((v) => (
              <li key={v.id} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                <span>{v.action === "viewed_contact" ? "The lawyer on your case viewed your contact details" : "A legal aid lawyer opened your case"}</span>
                <span className="text-muted">{new Date(v.created_at).toLocaleString("en-GB")}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Contact details are only shown to the lawyer who takes your case.</p>
      </Card>

      {fir?.url && (
        <p className="mt-4 text-sm">
          <a href={fir.url} target="_blank" rel="noreferrer" className="text-brand underline">
            View the FIR you uploaded
          </a>
        </p>
      )}

      <div className="mt-4"><DeleteCase caseId={row.id} hasLawyer={locked} /></div>

      {locked && <div className="mt-4"><Notice tone="blue">A lawyer now has this case. To change a detail, send them a message.</Notice></div>}
    </Page>
  );
}
