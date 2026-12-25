"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { splitSections, text, tri, triValue } from "@/lib/forms.ts";
import type { CaseRow } from "@/lib/cases.ts";
import { Button, Card, Choice, Notice, YES_NO_UNKNOWN, inputClass } from "@/app/components/ui";

export default function DetailsForm({ row }: { row: CaseRow }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // If the FIR was not read, the police station and sections are asked here.
  const askFir = row.sections.length === 0;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const ageText = text(form.get("age"));
    const answers: Record<string, unknown> = {
      arrest_date: text(form.get("arrest_date")),
      in_custody: tri(form.get("in_custody")),
      bail_status: text(form.get("bail_status")),
      trial_concluded: tri(form.get("trial_concluded")),
      sex: text(form.get("sex")),
      age: ageText === null ? null : Number(ageText),
      sick_or_infirm: tri(form.get("sick_or_infirm")),
      has_lawyer: tri(form.get("has_lawyer")),
    };
    if (askFir) {
      answers.police_station = text(form.get("police_station"));
      answers.sections = splitSections(text(form.get("sections")));
    }

    // Answers come from the family. Unknown answers are saved as unknown.
    const sources = { ...row.fact_sources };
    for (const [key, value] of Object.entries(answers)) {
      if (value === null || (Array.isArray(value) && value.length === 0)) delete sources[key];
      else sources[key] = "family";
    }

    const { error: updateError } = await createClient()
      .from("cases")
      .update({ ...answers, fact_sources: sources, status: "confirmed" })
      .eq("id", row.id);
    if (updateError) {
      setError(`Could not save: ${updateError.message}`);
      setSaving(false);
      return;
    }
    router.push(`/case/${row.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      {askFir && (
        <Card className="flex flex-col gap-4">
          <h2 className="font-semibold">From the FIR</h2>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Police station</span>
            <input name="police_station" defaultValue={row.police_station ?? ""} className={inputClass} dir="auto" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Offence sections</span>
            <input name="sections" placeholder="e.g. 302/34 PPC, 324 PPC" className={inputClass} dir="auto" />
            <span className="text-sm text-muted">As written on the FIR. Separate with commas.</span>
          </label>
        </Card>
      )}

      <Card className="flex flex-col gap-5">
        <h2 className="font-semibold">The arrest</h2>
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">Date of arrest</span>
          <input name="arrest_date" type="date" defaultValue={row.arrest_date ?? ""} className={inputClass} />
          <span className="text-sm text-muted">
            This is not the FIR date. It decides how long the person has been in custody.
          </span>
        </label>
        <Choice name="in_custody" label="Is the person still in custody?" options={YES_NO_UNKNOWN} defaultValue={triValue(row.in_custody)} />
        <Choice
          name="bail_status"
          label="Has bail been decided?"
          defaultValue={row.bail_status ?? ""}
          options={[
            ["none", "No bail granted"],
            ["granted_surety_unpaid", "Granted, but surety not arranged"],
            ["released", "Released on bail"],
            ["", "Don't know"],
          ]}
        />
        <Choice name="trial_concluded" label="Has the trial ended?" options={YES_NO_UNKNOWN} defaultValue={triValue(row.trial_concluded)} />
      </Card>

      <Card className="flex flex-col gap-5">
        <h2 className="font-semibold">The person</h2>
        <Choice
          name="sex"
          label="Sex"
          defaultValue={row.sex ?? ""}
          options={[
            ["male", "Male"],
            ["female", "Female"],
            ["", "Don't know"],
          ]}
        />
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">Age</span>
          <input name="age" type="number" min={0} max={120} defaultValue={row.age ?? ""} className={`${inputClass} max-w-32`} />
        </label>
        <Choice name="sick_or_infirm" label="Seriously sick or infirm?" options={YES_NO_UNKNOWN} defaultValue={triValue(row.sick_or_infirm)} />
        <Choice name="has_lawyer" label="Does the person already have a lawyer?" options={YES_NO_UNKNOWN} defaultValue={triValue(row.has_lawyer)} />
      </Card>

      {error && <Notice tone="red">{error}</Notice>}

      <Button type="submit" disabled={saving}>
        {saving ? "Saving…" : "See the summary"}
      </Button>
    </form>
  );
}
