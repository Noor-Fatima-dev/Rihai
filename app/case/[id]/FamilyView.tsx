import type { Assessment } from "@/lib/assessment/index.ts";
import { STATUS_STAGE, type CaseRow, type LawyerProfile, type MessageRow } from "@/lib/cases.ts";
import { formatPhone } from "@/lib/phone.ts";
import { formatDate, formatDateTime } from "@/lib/format.ts";
import { translate, type Key, type Lang } from "@/lib/i18n/strings.ts";
import { Card, LinkButton, Notice, Page } from "@/app/components/ui";
import { Steps } from "@/app/components/Steps";
import CopyCode from "@/app/components/CopyCode";
import Listen from "@/app/components/Listen";
import MessageThread from "@/app/components/MessageThread";
import DeleteCase from "@/app/components/DeleteCase";

interface Props {
  lang: Lang;
  row: CaseRow;
  assessment: Assessment;
  files: { id: string; kind: string; url: string | null }[];
  activity: { id: number; action: string; created_at: string }[];
  lawyer: LawyerProfile | null;
  messages: MessageRow[];
  views: { id: number; action: string; created_at: string }[];
  summary: string;
}

export default function FamilyView({ lang, row, assessment, files, activity, lawyer, messages, views, summary }: Props) {
  const t = (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const date = (iso: string, withTime = false) => (withTime ? formatDateTime(iso, lang) : formatDate(iso, lang));
  const stage = STATUS_STAGE[row.status] ?? 0;
  const locked = row.assigned_lawyer !== null;
  const fir = files.find((f) => f.kind === "fir");
  const unrecognised = assessment.category === "NEEDS_INFORMATION" && assessment.unknownSections.length > 0;
  const explainKey = `explain.${assessment.category}` as Key;

  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} lang={lang}>
      <Page>
        <Steps current="summary" />
        <h1 className="text-2xl font-bold" dir="auto">{row.person_name}</h1>
        {(row.police_station || row.sections.length > 0) && (
          <p className="flex flex-wrap gap-x-3 text-muted">
            {row.police_station && <span dir="auto">{row.police_station}</span>}
            {row.sections.length > 0 && <span dir="ltr">{row.sections.join(", ")}</span>}
          </p>
        )}

        {lawyer ? (
          <Card className="mt-5 border-emerald-300 bg-emerald-50">
            <h2 className="font-semibold text-emerald-900">{t("sum.taken.t")}</h2>
            <p className="mt-2" dir="auto">
              <strong>{lawyer.full_name ?? t("sum.anyLawyer")}</strong>
              {lawyer.organisation && <span className="text-muted"> · {lawyer.organisation}</span>}
            </p>
            <p className="text-sm">
              {t("sum.taken.b")} {lawyer.phone ? t("sum.taken.here") : t("sum.taken.msg")}
            </p>
            {lawyer.phone && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="font-semibold" dir="ltr">{formatPhone(lawyer.phone)}</span>
                <LinkButton href={`tel:+${lawyer.phone}`} variant="secondary">{t("sum.call")}</LinkButton>
                <LinkButton href={`https://wa.me/${lawyer.phone}`} variant="secondary" target="_blank" rel="noreferrer">{t("sum.whatsapp")}</LinkButton>
              </div>
            )}
          </Card>
        ) : (
          <Card className="mt-5 border-amber-200 bg-amber-50">
            <h2 className="font-semibold">{t("sum.waiting.t")}</h2>
            <p className="mt-1 text-sm">{t("sum.waiting.b")}</p>
            <div className="mt-3"><Listen keys={["sum.waiting.b"]} /></div>
          </Card>
        )}

        <Card className="mt-4">
          <h2 className="font-semibold">{t("sum.code.t")}</h2>
          <div className="mt-2" dir="ltr"><CopyCode code={row.tracking_code} /></div>
          <p className="mt-2 text-sm text-muted">{t("sum.code.b")}</p>
        </Card>

        <Card className="mt-4">
          <h2 className="font-semibold">{t("sum.where")}</h2>
          <ol className="mt-4 grid grid-cols-4 gap-1 text-center text-xs sm:text-sm">
            {([0, 1, 2, 3] as const).map((i) => (
              <li key={i} className="flex flex-col items-center gap-1.5">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full font-bold ${i <= stage ? "bg-brand text-white" : "border border-line text-muted"}`}>
                  {i <= stage ? "✓" : i + 1}
                </span>
                <span className={i <= stage ? "font-medium" : "text-muted"}>{t(`st.${i}`)}</span>
              </li>
            ))}
          </ol>
        </Card>

        {summary && (
          <Card className="mt-4 border-sky-200 bg-sky-50">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-900">{t("review.oneLine")}</h2>
            <p className="mt-2 text-lg" dir="ltr" lang="en">{summary}</p>
            <p className="mt-2 text-xs text-muted">{t("sum.oneLineNote")}</p>
          </Card>
        )}

        <Card className="mt-4">
          <h2 className="font-semibold">{t("sum.means")}</h2>
          <p className="mt-2">{unrecognised ? t("sum.unrecognised") : t(explainKey)}</p>
          {assessment.daysInCustody !== null && (
            <p className="mt-2 text-muted">{t("sum.daysHeld", { n: assessment.daysInCustody })}</p>
          )}
          <p className="mt-3 text-sm text-muted">{t("sum.notDecision")}</p>
          <div className="mt-3">
            <Listen keys={[unrecognised ? "sum.unrecognised" : explainKey, "sum.notDecision"]} />
          </div>
        </Card>

        {assessment.missing.length > 0 && assessment.category !== "NOT_APPLICABLE" && (
          <Card className="mt-4 border-amber-200 bg-amber-50">
            <h2 className="font-semibold">{t("sum.missing.t")}</h2>
            <ul className="mt-2 list-disc ps-5 text-sm">
              {assessment.missing.map((f) => (
                <li key={f}>{t(`fact.${f}`)}</li>
              ))}
            </ul>
            {!locked && (
              <LinkButton href={`/case/${row.id}/interview`} className="mt-4">{t("sum.addDetails")}</LinkButton>
            )}
          </Card>
        )}

        <Card className="mt-4">
          <h2 className="font-semibold">{t("sum.next.t")}</h2>
          <ol className="mt-2 list-decimal ps-5 text-sm">
            <li>{t("sum.next.1")}</li>
            <li>{t("sum.next.2")}</li>
            <li>{t("sum.next.3")}</li>
          </ol>
          {!locked && <p className="mt-3 text-sm text-muted">{t("sum.next.edit")}</p>}
        </Card>

        <div className="mt-4">
          <MessageThread caseId={row.id} messages={messages} asFamily enabled={locked} />
        </div>

        {activity.length > 0 && (
          <Card className="mt-4">
            <h2 className="font-semibold">{t("hist.title")}</h2>
            <ul className="mt-2 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                  <span>{STRING_OR(t, `activity.${a.action}`, a.action)}</span>
                  <span className="text-muted">{date(a.created_at)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="mt-4">
          <h2 className="font-semibold">{t("views.title")}</h2>
          {views.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("views.none")}</p>
          ) : (
            <ul className="mt-2 text-sm">
              {views.map((v) => (
                <li key={v.id} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                  <span>{t(v.action === "viewed_contact" ? "views.contact" : "views.case")}</span>
                  <span className="text-muted">{date(v.created_at, true)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">{t("views.note")}</p>
        </Card>

        {fir?.url && (
          <p className="mt-4 text-sm">
            <a href={fir.url} target="_blank" rel="noreferrer" className="text-brand underline">{t("sum.viewFir")}</a>
          </p>
        )}

        <div className="mt-4"><DeleteCase caseId={row.id} hasLawyer={locked} /></div>

        {locked && (
          <div className="mt-4"><Notice tone="blue">{t("sum.locked")}</Notice></div>
        )}
      </Page>
    </div>
  );
}

/** Translate a dynamic key if it exists; otherwise show the fallback. */
function STRING_OR(t: (key: Key) => string, key: string, fallback: string): string {
  const out = t(key as Key);
  return out === key ? fallback : out;
}
