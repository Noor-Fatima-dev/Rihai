import type { Assessment } from "@/lib/assessment/index.ts";
import { STATUS_STAGE, type CaseRow, type LawyerProfile, type MessageRow } from "@/lib/cases.ts";
import { formatPhone } from "@/lib/phone.ts";
import { formatDate, formatDateTime } from "@/lib/format.ts";
import { translate, type Key, type Lang } from "@/lib/i18n/strings.ts";
import { Badge, Card, LinkButton, Notice, Page } from "@/app/components/ui";
import CopyCode from "@/app/components/CopyCode";
import Listen from "@/app/components/Listen";
import MessageThread from "@/app/components/MessageThread";
import DeleteCase from "@/app/components/DeleteCase";
import FamilyTabs from "./FamilyTabs";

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
  const missingCount = assessment.category !== "NOT_APPLICABLE" ? assessment.missing.length : 0;

  const overviewPanel = (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Hero identity & status card */}
      <Card className="bg-gradient-to-br from-white via-white to-brand-soft/45 md:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl" dir="auto">
              {row.person_name}
            </h1>
            {(row.police_station || row.sections.length > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {row.police_station && (
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-foreground" dir="auto">
                    {row.police_station}
                  </span>
                )}
                {row.sections.length > 0 && (
                  <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand" dir="ltr">
                    {row.sections.join(", ")}
                  </span>
                )}
              </div>
            )}
          </div>
          <Badge tone={lawyer ? "green" : "amber"}>
            {lawyer ? t("st.2") : t("sum.waiting.t")}
          </Badge>
        </div>

        {assessment.daysInCustody !== null && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-line/70 bg-white/90 px-3.5 py-2 text-sm font-medium text-foreground">
            <span className="inline-block h-2 w-2 rounded-full bg-brand" aria-hidden />
            <span>{t("sum.daysShort", { n: assessment.daysInCustody })}</span>
          </div>
        )}
      </Card>

      {/* Primary action / lawyer card */}
      {lawyer ? (
        <Card className="border-emerald-200 bg-emerald-50/90">
          <h2 className="text-base font-bold text-emerald-950">{t("sum.taken.t")}</h2>
          <p className="mt-1.5 text-[15px]" dir="auto">
            <strong>{lawyer.full_name ?? t("sum.anyLawyer")}</strong>
            {lawyer.organisation && <span className="text-muted"> · {lawyer.organisation}</span>}
          </p>
          <p className="mt-1 text-sm text-emerald-900/80">
            {t("sum.taken.b")} {lawyer.phone ? t("sum.taken.here") : t("sum.taken.msg")}
          </p>
          {lawyer.phone && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-white/90 px-3.5 py-2 text-sm font-semibold text-foreground ring-1 ring-emerald-200" dir="ltr">
                {formatPhone(lawyer.phone)}
              </span>
              <LinkButton href={`tel:+${lawyer.phone}`} variant="primary" className="!px-4 !py-2 !text-sm">
                {t("sum.call")}
              </LinkButton>
              <LinkButton href={`https://wa.me/${lawyer.phone}`} variant="secondary" target="_blank" rel="noreferrer" className="!px-4 !py-2 !text-sm">
                {t("sum.whatsapp")}
              </LinkButton>
            </div>
          )}
        </Card>
      ) : (
        <Card className="border-amber-200/90 bg-amber-50/90">
          <h2 className="text-base font-bold text-amber-950">{t("sum.waiting.t")}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-amber-950/85">{t("sum.waiting.b")}</p>
          <div className="mt-3"><Listen keys={["sum.waiting.b"]} /></div>
        </Card>
      )}

      {/* Case code card */}
      <Card>
        <h2 className="text-base font-bold">{t("sum.code.t")}</h2>
        <div className="mt-3" dir="ltr"><CopyCode code={row.tracking_code} /></div>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">{t("sum.code.b")}</p>
      </Card>

      {/* Quick plain-language snapshot */}
      <Card className="md:col-span-2">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-bold">{t("sum.means")}</h2>
          <Listen keys={[unrecognised ? "sum.unrecognised" : explainKey, "sum.notDecision"]} />
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed">{unrecognised ? t("sum.unrecognised") : t(explainKey)}</p>
        <p className="mt-3 text-xs leading-relaxed text-muted">{t("sum.notDecision")}</p>
      </Card>
    </div>
  );

  const detailsPanel = (
    <div className="grid gap-4 md:grid-cols-2">
      {summary && (
        <Card className="border-sky-200/90 bg-sky-50/90">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-900">{t("review.oneLine")}</h2>
          <p className="mt-2.5 text-[17px] leading-relaxed text-sky-950" dir="ltr" lang="en">{summary}</p>
          <p className="mt-3 text-xs leading-relaxed text-muted">{t("sum.oneLineNote")}</p>
        </Card>
      )}

      <Card>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-bold">{t("sum.means")}</h2>
          <Listen keys={[unrecognised ? "sum.unrecognised" : explainKey, "sum.notDecision"]} />
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed">{unrecognised ? t("sum.unrecognised") : t(explainKey)}</p>
        {assessment.daysInCustody !== null && (
          <p className="mt-2 text-sm text-muted">{t("sum.daysHeld", { n: assessment.daysInCustody })}</p>
        )}
        <p className="mt-3 text-xs leading-relaxed text-muted">{t("sum.notDecision")}</p>
      </Card>

      {missingCount > 0 && (
        <Card className="border-amber-200/90 bg-amber-50/90">
          <h2 className="text-base font-bold text-amber-950">{t("sum.missing.t")}</h2>
          <ul className="mt-2.5 flex flex-col gap-1.5 text-sm">
            {assessment.missing.map((f) => (
              <li key={f} className="flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 font-medium text-amber-950 ring-1 ring-amber-200/60">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
                <span>{t(`fact.${f}`)}</span>
              </li>
            ))}
          </ul>
          {!locked && (
            <LinkButton href={`/case/${row.id}/interview`} className="mt-4 w-full sm:w-auto">
              {t("sum.addDetails")}
            </LinkButton>
          )}
        </Card>
      )}

      {fir?.url && (
        <Card className="!p-4">
          <a
            href={fir.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-3 rounded-2xl px-2 py-1 transition hover:bg-brand-soft/50"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                </svg>
              </span>
              <div>
                <p className="text-[15px] font-semibold text-foreground">{t("sum.viewFir")}</p>
                <p className="text-xs text-muted">{t("sum.openFir")}</p>
              </div>
            </div>
            <span className="text-muted" aria-hidden>{lang === "ur" ? "←" : "→"}</span>
          </a>
        </Card>
      )}

      {locked && <div className="md:col-span-2"><Notice tone="blue">{t("sum.locked")}</Notice></div>}
    </div>
  );

  const messagesPanel = (
    <Card className="min-h-[340px]">
      <MessageThread caseId={row.id} messages={messages} asFamily enabled={locked} bare />
    </Card>
  );

  const progressPanel = (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="md:col-span-2">
        <h2 className="text-base font-bold">{t("sum.where")}</h2>
        <ol className="mt-4 grid grid-cols-4 gap-1.5 text-center text-[11px] sm:text-xs">
          {([0, 1, 2, 3] as const).map((i) => (
            <li key={i} className="flex flex-col items-center gap-1.5">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition ${
                  i <= stage ? "bg-brand text-white shadow-xs" : "border border-line bg-stone-50 text-muted"
                }`}
              >
                {i <= stage ? "✓" : i + 1}
              </span>
              <span className={`leading-tight ${i <= stage ? "font-semibold text-foreground" : "text-muted"}`}>
                {t(`st.${i}`)}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="text-base font-bold">{t("sum.next.t")}</h2>
        <ol className="mt-3 flex flex-col gap-2.5 text-sm">
          {([1, 2, 3] as const).map((n) => (
            <li key={n} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                {n}
              </span>
              <span className="pt-0.5 leading-relaxed">{t(`sum.next.${n}`)}</span>
            </li>
          ))}
        </ol>
        {!locked && <p className="mt-3 text-xs text-muted">{t("sum.next.edit")}</p>}
      </Card>

      {activity.length > 0 && (
        <Card>
          <h2 className="text-base font-bold">{t("hist.title")}</h2>
          <ul className="mt-3 flex flex-col text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line/60 py-2.5 last:border-0">
                <span className="font-medium">{STRING_OR(t, `activity.${a.action}`, a.action)}</span>
                <span className="shrink-0 text-xs text-muted">{date(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="text-base font-bold">{t("views.title")}</h2>
        {views.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t("views.none")}</p>
        ) : (
          <ul className="mt-3 flex flex-col text-sm">
            {views.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 border-b border-line/60 py-2.5 last:border-0">
                <span>{t(v.action === "viewed_contact" ? "views.contact" : "views.case")}</span>
                <span className="shrink-0 text-xs text-muted">{date(v.created_at, true)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2.5 text-xs text-muted">{t("views.note")}</p>
      </Card>

      <div className="md:col-span-2"><DeleteCase caseId={row.id} hasLawyer={locked} /></div>
    </div>
  );

  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} lang={lang}>
      <Page>
        <FamilyTabs
          lang={lang}
          messageCount={messages.length}
          missingCount={missingCount}
          overview={overviewPanel}
          details={detailsPanel}
          messages={messagesPanel}
          progress={progressPanel}
        />
      </Page>
    </div>
  );
}

/** Translate a dynamic key if it exists; otherwise show the fallback. */
function STRING_OR(t: (key: Key) => string, key: string, fallback: string): string {
  const out = t(key as Key);
  return out === key ? fallback : out;
}
