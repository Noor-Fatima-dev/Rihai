import type { Assessment } from "@/lib/assessment/index.ts";
import { CATEGORY_LABEL, FIELD_LABEL } from "@/lib/cases.ts";

const LEVEL_STYLE = {
  URGENT: "bg-red-100 text-red-800",
  HIGH: "bg-orange-100 text-orange-800",
  MEDIUM: "bg-yellow-100 text-yellow-800",
  LOW: "bg-slate-100 text-slate-700",
} as const;

export function PriorityBadge({ assessment }: { assessment: Assessment }) {
  const { level, score } = assessment.priority;
  return (
    <span className={`rounded px-2 py-0.5 text-sm font-medium ${LEVEL_STYLE[level]}`}>
      {level} · {score}
    </span>
  );
}

export default function AssessmentView({ assessment }: { assessment: Assessment }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{CATEGORY_LABEL[assessment.category]}</h2>
        <PriorityBadge assessment={assessment} />
      </div>

      <ul className="list-disc pl-5">
        {assessment.reasons.map((r) => (
          <li key={r.code}>{r.text}</li>
        ))}
      </ul>

      {assessment.daysInCustody !== null && (
        <p className="text-slate-600">
          In custody for {assessment.daysInCustody} days
          {assessment.statutoryLimitDays !== null &&
            ` (statutory limit: ${assessment.statutoryLimitDays} days)`}
          .
        </p>
      )}

      {assessment.missing.length > 0 && (
        <div className="rounded bg-amber-50 p-3">
          <h3 className="font-medium">Still needed</h3>
          <p className="text-sm text-slate-700">
            {assessment.missing.map((f) => FIELD_LABEL[f]).join(" · ")}
          </p>
        </div>
      )}

      {assessment.lawyerChecks.length > 0 && (
        <div className="rounded bg-slate-50 p-3">
          <h3 className="font-medium">For the lawyer to check</h3>
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {assessment.lawyerChecks.map((c) => (
              <li key={c.code}>{c.text}</li>
            ))}
          </ul>
        </div>
      )}

      <details className="text-sm text-slate-600">
        <summary>How the priority was worked out</summary>
        <ul className="list-disc pl-5">
          {assessment.priority.reasons.map((r) => (
            <li key={r.code}>{r.text}</li>
          ))}
        </ul>
      </details>

      <p className="text-sm text-slate-500">
        This is not legal advice and does not decide guilt or promise release. A lawyer will
        review this case.
      </p>
    </section>
  );
}
