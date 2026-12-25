"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

// A yes / no / don't know answer. "Don't know" is saved as null, never guessed.
function tri(value: FormDataEntryValue | null): boolean | null {
  if (value === "yes") return true;
  if (value === "no") return false;
  return null;
}

function text(value: FormDataEntryValue | null): string | null {
  const s = typeof value === "string" ? value.trim() : "";
  return s === "" ? null : s;
}

function TriState({ name, label }: { name: string; label: string }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="font-medium">{label}</legend>
      <div className="flex gap-4">
        {[
          ["yes", "Yes"],
          ["no", "No"],
          ["", "Don't know"],
        ].map(([value, text]) => (
          <label key={value} className="flex items-center gap-1">
            <input type="radio" name={name} value={value} defaultChecked={value === ""} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const input = "rounded border border-slate-300 px-3 py-2";

export default function CaseForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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

      const aiConsent = form.get("consent_ai") === "on";
      const ageText = text(form.get("age"));
      const facts = {
        police_station: text(form.get("police_station")),
        sections: (text(form.get("sections")) ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        arrest_date: text(form.get("arrest_date")),
        in_custody: tri(form.get("in_custody")),
        bail_status: text(form.get("bail_status")),
        trial_concluded: tri(form.get("trial_concluded")),
        sex: text(form.get("sex")),
        age: ageText === null ? null : Number(ageText),
        sick_or_infirm: tri(form.get("sick_or_infirm")),
        has_lawyer: tri(form.get("has_lawyer")),
      };

      // Everything on this form comes from the family or volunteer.
      const fact_sources = Object.fromEntries(
        Object.entries(facts)
          .filter(([, v]) => v !== null && !(Array.isArray(v) && v.length === 0))
          .map(([k]) => [k, "family"]),
      );

      const { data: created, error: insertError } = await supabase
        .from("cases")
        .insert({
          ...facts,
          person_name: text(form.get("person_name")),
          fact_sources,
          consent_at: new Date().toISOString(),
          consent_ai_at: aiConsent ? new Date().toISOString() : null,
        })
        .select("id")
        .single();
      if (insertError) throw new Error(`Could not save the case: ${insertError.message}`);

      const file = form.get("fir");
      const hasFile = file instanceof File && file.size > 0;
      if (hasFile) {
        const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
        const path = `${created.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("case-documents")
          .upload(path, file, { contentType: file.type });
        if (uploadError) throw new Error(`Case saved, but the FIR upload failed: ${uploadError.message}`);
        const { error: docError } = await supabase
          .from("documents")
          .insert({ case_id: created.id, storage_path: path, kind: "fir" });
        if (docError) throw new Error(`Case saved, but the FIR record failed: ${docError.message}`);
      }

      // With AI consent and a FIR, go on to check what the AI read.
      router.push(hasFile && aiConsent ? `/case/${created.id}/review` : `/case/${created.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="font-medium">Name of the person in custody *</span>
        <input name="person_name" required className={input} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">FIR photo</span>
        <input name="fir" type="file" accept="image/*,application/pdf" />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">Police station</span>
        <input name="police_station" className={input} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">Offence sections</span>
        <input name="sections" placeholder="e.g. 302/34 PPC, 324 PPC" className={input} />
        <span className="text-sm text-slate-500">As written on the FIR. Separate with commas.</span>
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">Date of arrest</span>
        <input name="arrest_date" type="date" className={input} />
        <span className="text-sm text-slate-500">Leave empty if you don&apos;t know.</span>
      </label>

      <TriState name="in_custody" label="Is the person still in custody?" />

      <label className="flex flex-col gap-1">
        <span className="font-medium">Bail</span>
        <select name="bail_status" defaultValue="" className={input}>
          <option value="">Don&apos;t know</option>
          <option value="none">No bail granted</option>
          <option value="granted_surety_unpaid">Bail granted, but surety not arranged</option>
          <option value="released">Released on bail</option>
        </select>
      </label>

      <TriState name="trial_concluded" label="Has the trial ended?" />

      <label className="flex flex-col gap-1">
        <span className="font-medium">Sex</span>
        <select name="sex" defaultValue="" className={input}>
          <option value="">Don&apos;t know</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="font-medium">Age</span>
        <input name="age" type="number" min={0} max={120} className={input} />
      </label>

      <TriState name="sick_or_infirm" label="Is the person seriously sick or infirm?" />
      <TriState name="has_lawyer" label="Does the person already have a lawyer?" />

      <label className="flex items-start gap-2 rounded bg-slate-50 p-3">
        <input name="consent" type="checkbox" required className="mt-1" />
        <span>
          I agree that Rihai may store these details and the FIR, and share them with legal aid
          lawyers to help this person. *
        </span>
      </label>

      <label className="flex items-start gap-2 rounded bg-slate-50 p-3">
        <input name="consent_ai" type="checkbox" className="mt-1" />
        <span>
          Optional: I agree that the FIR photo may be sent to Google&apos;s Gemini AI to be read
          automatically. If I do not agree, I will type the details myself.
        </span>
      </label>

      {error && <p className="rounded bg-red-50 p-3 text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="rounded bg-emerald-700 px-4 py-3 font-medium text-white disabled:opacity-50"
      >
        {saving ? "Saving…" : "Submit case"}
      </button>
    </form>
  );
}
