"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { normalisePkPhone } from "@/lib/phone.ts";
import { useT } from "@/app/components/I18n";
import { Button, Notice, inputClass } from "@/app/components/ui";

export default function ClaimForm() {
  const router = useRouter();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const phone = normalisePkPhone(String(form.get("phone") ?? ""));
    if (!phone) return setError(t("track.badPhone"));
    const code = String(form.get("code") ?? "").trim();

    setBusy(true);
    const supabase = createClient();
    const { data: current } = await supabase.auth.getUser();
    if (!current.user) {
      const { error: signInError } = await supabase.auth.signInAnonymously();
      if (signInError) {
        setError(`Could not start a session: ${signInError.message}`);
        return setBusy(false);
      }
    }
    const { data: caseId, error: rpcError } = await supabase.rpc("claim_case", { p_code: code, p_phone: phone });
    if (rpcError || !caseId) {
      // One message for every failure, so nobody can learn which codes exist.
      setError(t("track.notFound"));
      return setBusy(false);
    }
    router.push(`/case/${caseId}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">{t("track.code")}</span>
        <input name="code" required placeholder="RH-XXXXX-XXXXX" className={`${inputClass} uppercase`} autoComplete="off" dir="ltr" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">{t("track.phone")}</span>
        <input name="phone" type="tel" required placeholder="0300 1234567" className={inputClass} dir="ltr" />
      </label>
      {error && <Notice tone="red">{error}</Notice>}
      <Button type="submit" disabled={busy}>
        {busy ? t("track.opening") : t("track.open")}
      </Button>
    </form>
  );
}
