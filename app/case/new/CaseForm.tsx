"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { text } from "@/lib/forms.ts";
import { normalisePkPhone } from "@/lib/phone.ts";
import { CONSENT_VERSION } from "@/lib/consent.ts";
import type { Key } from "@/lib/i18n/strings.ts";
import { useT } from "@/app/components/I18n";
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

export default function CaseForm({ aiOnFreeTier }: { aiOnFreeTier: boolean }) {
  const router = useRouter();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();

      const phone = normalisePkPhone(String(form.get("phone") ?? ""));
      if (!phone) throw new Error(t("new.err.phone"));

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
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <div>
        <Listen keys={["new.intro"]} />
      </div>

      <Card className="flex flex-col gap-5">
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">{t("new.name")}</span>
          <input name="person_name" required className={inputClass} dir="auto" />
        </label>

        <div>
          <span className="font-semibold">{t("new.fir")}</span>
          <label className="mt-1.5 flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-line bg-stone-50 px-4 py-8 text-center hover:border-brand">
            <span className="text-3xl" aria-hidden>📄</span>
            <span className="font-medium text-brand">{fileName ?? t("new.tap")}</span>
            <span className="text-sm text-muted">{t("new.fileHint")}</span>
            <input
              name="fir"
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              className="sr-only"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
            />
          </label>
        </div>
      </Card>

      <Card className="flex flex-col gap-5">
        <div>
          <h2 className="font-semibold">{t("new.contact.title")}</h2>
          <p className="text-sm text-muted">{t("new.contact.hint")}</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">{t("new.yourName")}</span>
          <input name="contact_name" required className={inputClass} dir="auto" autoComplete="name" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">{t("new.relationship")}</span>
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
          <span className="font-semibold">{t("new.phone")}</span>
          <input name="phone" type="tel" required placeholder="0300 1234567" className={inputClass} autoComplete="tel" dir="ltr" />
          <span className="text-sm text-muted">{t("new.phoneHint")}</span>
        </label>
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
          <span className="font-semibold">{t("new.bestTime")}</span>
          <input name="best_time" placeholder={t("new.bestTimePh")} className={inputClass} dir="auto" />
        </label>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{t("new.perm.title")}</h2>
        <label className="flex items-start gap-3">
          <input name="consent" type="checkbox" required className="mt-1.5 h-4 w-4 accent-[#0f5c4d]" />
          <span>{t("new.consentStore")}</span>
        </label>
        <label className="flex items-start gap-3">
          <input name="consent_ai" type="checkbox" className="mt-1.5 h-4 w-4 accent-[#0f5c4d]" />
          <span>{t("new.consentAi")}</span>
        </label>
        {aiOnFreeTier && <Notice tone="amber">{t("new.freeTier")}</Notice>}
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <Button type="submit" disabled={saving}>
        {saving ? t("common.saving") : t("new.continue")}
      </Button>
    </form>
  );
}
