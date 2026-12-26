"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { text } from "@/lib/forms.ts";
import { normalisePkPhone } from "@/lib/phone.ts";
import { CONSENT_VERSION } from "@/lib/consent.ts";
import type { Key } from "@/lib/i18n/strings.ts";
import { useLang, useT } from "@/app/components/I18n";
import Listen from "@/app/components/Listen";
import { Button, Card, Choice, Notice, inputClass } from "@/app/components/ui";

const RELATIONSHIPS = [
  ["Mother", "rel.0"],
  ["Father", "rel.1"],
  ["Wife or husband", "rel.2"],
  ["Son or daughter", "rel.3"],
  ["Brother or sister", "rel.4"],
  ["Other relative", "rel.5"],
  ["Friend", "rel.6"],
  ["Volunteer or NGO worker", "rel.7"],
] as const satisfies readonly (readonly [string, Key])[];

type WizardStep = 0 | 1 | 2;

export default function CaseForm({ aiOnFreeTier }: { aiOnFreeTier: boolean }) {
  const router = useRouter();
  const lang = useLang();
  const t = useT();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<WizardStep>(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const isRtl = lang === "ur";

  const stepLabels: { label: string }[] = [
    { label: t("steps.fir") },
    { label: t("new.contact.title") },
    { label: t("new.perm.title") },
  ];

  function goNext() {
    setError(null);
    const el = formRef.current;
    if (!el) return;
    const data = new FormData(el);

    if (step === 0) {
      if (!text(data.get("person_name"))) {
        setError(t("new.name"));
        el.querySelector<HTMLInputElement>("input[name='person_name']")?.focus();
        return;
      }
      setStep(1);
    } else if (step === 1) {
      if (!text(data.get("contact_name"))) {
        setError(t("new.yourName"));
        el.querySelector<HTMLInputElement>("input[name='contact_name']")?.focus();
        return;
      }
      const phone = normalisePkPhone(String(data.get("phone") ?? ""));
      if (!phone) {
        setError(t("new.err.phone"));
        el.querySelector<HTMLInputElement>("input[name='phone']")?.focus();
        return;
      }
      setStep(2);
    }
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setError(null);
    setStep((s) => (s > 0 ? ((s - 1) as WizardStep) : 0));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 2) {
      goNext();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();

      const phone = normalisePkPhone(String(form.get("phone") ?? ""));
      if (!phone) {
        setStep(1);
        throw new Error(t("new.err.phone"));
      }

      // Families don't need an account: sign in anonymously if not signed in.
      const { data: current } = await supabase.auth.getUser();
      if (current.user) {
        const { data: me } = await supabase.from("profiles").select("role").eq("id", current.user.id).maybeSingle();
        if (me?.role === "lawyer") throw new Error(t("guard.lawyer"));
      }
      if (!current.user) {
        const { error: signInError } = await supabase.auth.signInAnonymously();
        if (signInError) throw new Error(signInError.message);
      }

      const aiConsent = form.get("consent_ai") === "on";
      const now = new Date().toISOString();
      const { data: created, error: insertError } = await supabase
        .from("cases")
        .insert({
          person_name: text(form.get("person_name")),
          consent_at: now,
          consent_ai_at: aiConsent ? now : null,
          consent_version: CONSENT_VERSION,
        })
        .select("id, tracking_code")
        .single();
      if (insertError) throw new Error(insertError.message);

      const { error: contactError } = await supabase.from("case_contacts").insert({
        case_id: created.id,
        contact_name: text(form.get("contact_name")),
        relationship: text(form.get("relationship")),
        phone,
        preferred_channel: text(form.get("preferred_channel")) ?? "either",
        contact_language: text(form.get("contact_language")),
        best_time: text(form.get("best_time")),
      });
      if (contactError) throw new Error(contactError.message);

      const file = form.get("fir");
      const hasFile = file instanceof File && file.size > 0;
      if (hasFile) {
        const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
        const path = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("case-documents")
          .upload(path, file, { contentType: file.type });
        if (uploadError) throw new Error(uploadError.message);
        const { error: docError } = await supabase
          .from("documents")
          .insert({ case_id: created.id, storage_path: path, kind: "fir" });
        if (docError) throw new Error(docError.message);
      }

      // With AI consent and a FIR, check what was read; otherwise go straight to the questions.
      router.push(`/case/${created.id}/${hasFile && aiConsent ? "review" : "details"}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-5 pb-20 sm:pb-6">
      {/* Top toolbar: Listen + compact pill sub-stepper */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-line/70 bg-white/85 p-1.5 shadow-apple backdrop-blur">
          {stepLabels.map((s, i) => {
            const active = i === step;
            const done = i < step;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  if (i <= step) {
                    setError(null);
                    setStep(i as WizardStep);
                  }
                }}
                disabled={i > step}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "bg-brand text-white shadow-xs"
                    : done
                      ? "bg-brand-soft text-brand hover:bg-brand-soft/80"
                      : "text-muted opacity-70"
                }`}
              >
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/25 text-[11px] font-bold">
                  {done ? "✓" : i + 1}
                </span>
                <span className="max-w-[11rem] truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
        <Listen keys={["new.intro"]} />
      </div>

      {/* STEP 1: Person & FIR (2-column dashboard grid) */}
      <div className={step === 0 ? "grid gap-4 md:grid-cols-2" : "hidden"}>
        <Card className="flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-2">
              <span className="text-[15px] font-semibold">{t("new.name")}</span>
              <input name="person_name" required className={inputClass} dir="auto" />
            </label>
            <div className="rounded-2xl bg-brand-soft/55 p-4 text-sm leading-relaxed text-foreground">
              <p className="font-semibold text-brand">{t("home.s1.t")}</p>
              <p className="mt-1 text-muted">{t("home.s1.b")}</p>
            </div>
          </div>
          <p className="text-xs text-muted">{t("new.contact.hint")}</p>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <span className="text-[15px] font-semibold">{t("new.fir")}</span>
          <label className="flex min-h-[210px] flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line bg-stone-50/80 px-5 py-8 text-center transition hover:border-brand hover:bg-brand-soft/25">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-2xl shadow-xs ring-1 ring-line/60" aria-hidden>
              {fileName ? "✓" : "📄"}
            </span>
            <span className="font-semibold text-brand">{fileName ?? t("new.tap")}</span>
            <span className="text-xs text-muted">{t("new.fileHint")}</span>
            <input
              name="fir"
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              className="sr-only"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
            />
          </label>
        </Card>
      </div>

      {/* STEP 2: Contact details (balanced 2-column grid) */}
      <div className={step === 1 ? "grid gap-4 md:grid-cols-2" : "hidden"}>
        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-base font-bold">{t("new.contact.title")}</h2>
            <p className="mt-0.5 text-sm text-muted">{t("new.contact.hint")}</p>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t("new.yourName")}</span>
            <input name="contact_name" required className={inputClass} dir="auto" autoComplete="name" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t("new.relationship")}</span>
            <select name="relationship" defaultValue="" className={inputClass}>
              <option value="">{t("new.choose")}</option>
              {RELATIONSHIPS.map(([value, key]) => (
                <option key={value} value={value}>
                  {t(key)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t("new.phone")}</span>
            <input name="phone" type="tel" required placeholder="0300 1234567" className={inputClass} autoComplete="tel" dir="ltr" />
            <span className="text-xs text-muted">{t("new.phoneHint")}</span>
          </label>
        </Card>

        <Card className="flex flex-col justify-between gap-5">
          <Choice
            name="preferred_channel"
            label={t("new.channel")}
            defaultValue="either"
            options={[["call", t("chan.call")], ["whatsapp", t("chan.whatsapp")], ["either", t("chan.either")]]}
          />
          <Choice
            name="contact_language"
            label={t("new.lang")}
            defaultValue="ur"
            options={[["ur", t("lang.ur")], ["pa", t("lang.pa")], ["en", t("lang.en")]]}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-semibold">{t("new.bestTime")}</span>
            <input name="best_time" placeholder={t("new.bestTimePh")} className={inputClass} dir="auto" />
          </label>
        </Card>
      </div>

      {/* STEP 3: Permissions & submit (2-column dashboard grid) */}
      <div className={step === 2 ? "grid gap-4 md:grid-cols-2" : "hidden"}>
        <Card className="flex flex-col gap-4">
          <h2 className="text-base font-bold">{t("new.perm.title")}</h2>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line/70 bg-stone-50/70 p-4 transition hover:bg-brand-soft/30">
            <input name="consent" type="checkbox" required className="mt-1 h-4 w-4 shrink-0 accent-[#0f5c4d]" />
            <span className="text-sm leading-relaxed">{t("new.consentStore")}</span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line/70 bg-stone-50/70 p-4 transition hover:bg-brand-soft/30">
            <input name="consent_ai" type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[#0f5c4d]" />
            <span className="text-sm leading-relaxed">{t("new.consentAi")}</span>
          </label>
        </Card>

        <Card className="flex flex-col justify-between gap-4">
          {aiOnFreeTier ? (
            <Notice tone="amber">{t("new.freeTier")}</Notice>
          ) : (
            <div className="rounded-2xl bg-brand-soft/60 p-4 text-sm leading-relaxed">
              <p className="font-semibold text-brand">{t("home.t3.t")}</p>
              <p className="mt-1 text-muted">{t("home.t3.b")}</p>
            </div>
          )}
          <div className="rounded-2xl border border-line/70 bg-stone-50/70 p-4 text-sm text-muted">
            <p className="font-semibold text-foreground">{t("sum.next.t")}</p>
            <p className="mt-1">{t("home.s2.b")}</p>
          </div>
        </Card>
      </div>

      {error && <Notice tone="red">{error}</Notice>}

      {/* Sticky / clean horizontal pill action bar */}
      <div className="flex items-center justify-between gap-3 pt-1">
        {step > 0 ? (
          <Button type="button" variant="secondary" onClick={goBack}>
            <span aria-hidden>{isRtl ? "→" : "←"}</span>
            <span>{t("tab.back")}</span>
          </Button>
        ) : (
          <span />
        )}

        {step < 2 ? (
          <Button type="button" onClick={goNext}>
            <span>{t("tab.next")}</span>
            <span aria-hidden>{isRtl ? "←" : "→"}</span>
          </Button>
        ) : (
          <Button type="submit" disabled={saving}>
            {saving ? t("common.saving") : t("new.continue")}
          </Button>
        )}
      </div>
    </form>
  );
}
