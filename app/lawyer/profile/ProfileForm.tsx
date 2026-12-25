"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { normalisePkPhone, formatPhone } from "@/lib/phone.ts";
import { text } from "@/lib/forms.ts";
import { Button, Notice, inputClass } from "@/app/components/ui";

interface Props {
  userId: string;
  fullName: string | null;
  phone: string | null;
  organisation: string | null;
}

export default function ProfileForm({ userId, fullName, phone, organisation }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const form = new FormData(event.currentTarget);
    const normalised = normalisePkPhone(String(form.get("phone") ?? ""));
    if (!normalised) return setError("Please enter a valid Pakistani phone number.");
    const name = text(form.get("full_name"));
    if (!name) return setError("Please enter your name.");

    setBusy(true);
    const { error: err } = await createClient()
      .from("profiles")
      .update({ full_name: name, phone: normalised, organisation: text(form.get("organisation")) })
      .eq("id", userId);
    setBusy(false);
    if (err) return setError(`Could not save: ${err.message}`);
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Your name *</span>
        <input name="full_name" required defaultValue={fullName ?? ""} className={inputClass} dir="auto" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Organisation</span>
        <input name="organisation" defaultValue={organisation ?? ""} placeholder="e.g. a legal aid NGO or bar association" className={inputClass} dir="auto" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Phone number *</span>
        <input name="phone" type="tel" required defaultValue={phone ? formatPhone(phone) : ""} className={inputClass} />
      </label>
      {error && <Notice tone="red">{error}</Notice>}
      {saved && <Notice tone="blue">Saved.</Notice>}
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
    </form>
  );
}
