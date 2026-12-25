"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { text } from "@/lib/forms.ts";
import { CONSENT_VERSION } from "@/lib/consent.ts";
import { normalisePkPhone } from "@/lib/phone.ts";
import { Button, Card, Choice, Notice, inputClass } from "@/app/components/ui";

export default function CaseForm({ aiOnFreeTier }: { aiOnFreeTier: boolean }) {
  const router = useRouter();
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

      // Families don't need an account: sign in anonymously if not signed in.
      const { data: current } = await supabase.auth.getUser();
      if (!current.user) {
        const { error: signInError } = await supabase.auth.signInAnonymously();
        if (signInError) throw new Error(`Could not start a session: ${signInError.message}`);
      }

      const phone = normalisePkPhone(String(form.get("phone") ?? ""));
      if (!phone) throw new Error("Please enter a valid Pakistani phone number, for example 0300 1234567.");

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
      if (insertError) throw new Error(`Could not save the case: ${insertError.message}`);

      const { error: contactError } = await supabase.from("case_contacts").insert({
        case_id: created.id,
        contact_name: text(form.get("contact_name")),
        relationship: text(form.get("relationship")),
        phone,
        preferred_channel: text(form.get("preferred_channel")) ?? "either",
        contact_language: text(form.get("contact_language")),
        best_time: text(form.get("best_time")),
      });
      if (contactError) throw new Error(`Could not save your contact details: ${contactError.message}`);

      const file = form.get("fir");
      const hasFile = file instanceof File && file.size > 0;
      if (hasFile) {
        const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
        const path = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("case-documents")
          .upload(path, file, { contentType: file.type });
        if (uploadError) throw new Error(`The FIR upload failed: ${uploadError.message}`);
        const { error: docError } = await supabase
          .from("documents")
          .insert({ case_id: created.id, storage_path: path, kind: "fir" });
        if (docError) throw new Error(`The FIR could not be recorded: ${docError.message}`);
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
      <Card className="flex flex-col gap-5">
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Name of the person in custody *</span>
          <input name="person_name" required className={inputClass} dir="auto" />
        </label>

        <div>
          <span className="font-semibold">Photo or PDF of the FIR</span>
          <label className="mt-1.5 flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-line bg-stone-50 px-4 py-8 text-center hover:border-brand">
            <span className="text-3xl" aria-hidden>📄</span>
            <span className="font-medium text-brand">{fileName ?? "Tap to choose or take a photo"}</span>
            <span className="text-sm text-muted">JPG, PNG or PDF, up to 10 MB</span>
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
          <h2 className="font-semibold">How can a lawyer reach you?</h2>
          <p className="text-sm text-muted">
            Only the lawyer who takes the case will see this. You also get a case code to open the
            case again later.
          </p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Your name *</span>
          <input name="contact_name" required className={inputClass} dir="auto" autoComplete="name" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Your relationship to the person</span>
          <select name="relationship" defaultValue="" className={inputClass}>
            <option value="">Choose…</option>
            {["Mother", "Father", "Wife or husband", "Son or daughter", "Brother or sister", "Other relative", "Friend", "Volunteer or NGO worker"].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Phone number *</span>
          <input name="phone" type="tel" required placeholder="0300 1234567" className={inputClass} autoComplete="tel" />
          <span className="text-sm text-muted">A number the lawyer can call or message.</span>
        </label>
        <Choice
          name="preferred_channel"
          label="How should the lawyer contact you?"
          defaultValue="either"
          options={[["call", "Phone call"], ["whatsapp", "WhatsApp"], ["either", "Either"]]}
        />
        <Choice
          name="contact_language"
          label="Which language do you prefer?"
          defaultValue="ur"
          options={[["ur", "Urdu"], ["pa", "Punjabi"], ["en", "English"]]}
        />
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Best time to call</span>
          <input name="best_time" placeholder="e.g. after 5 pm" className={inputClass} />
        </label>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Your permission</h2>
        <label className="flex items-start gap-3">
          <input name="consent" type="checkbox" required className="mt-1.5 h-4 w-4 accent-[#0f5c4d]" />
          <span>
            Rihai may store these details and the FIR, and share them with legal aid lawyers to help
            this person. <span className="text-muted">(required)</span>
          </span>
        </label>
        <label className="flex items-start gap-3">
          <input name="consent_ai" type="checkbox" className="mt-1.5 h-4 w-4 accent-[#0f5c4d]" />
          <span>
            The FIR photo may be sent to Google&apos;s Gemini AI to be read automatically.{" "}
            <span className="text-muted">
              (optional. If you do not agree, you will type the details yourself.)
            </span>
          </span>
        </label>
        {aiOnFreeTier && (
          <Notice tone="amber">
            <strong>Test version.</strong> This version uses Google&apos;s free AI service, where Google
            may use what is sent to improve its products and its staff may read it. Please upload only
            sample documents, not a real family&apos;s FIR.
          </Notice>
        )}
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <Button type="submit" disabled={saving}>
        {saving ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}
