"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useT } from "@/app/components/I18n";
import { Button, Card, Notice } from "@/app/components/ui";

/** The family's right to withdraw: removes the files first, then the case and everything linked to it. */
export default function DeleteCase({ caseId, hasLawyer }: { caseId: string; hasLawyer: boolean }) {
  const router = useRouter();
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data: docs } = await supabase.from("documents").select("storage_path").eq("case_id", caseId);
    const paths = (docs ?? []).map((d) => d.storage_path as string);
    if (paths.length > 0) {
      const { data: removed, error: fileError } = await supabase.storage.from("case-documents").remove(paths);
      if (fileError || (removed ?? []).length !== paths.length) {
        setError("Could not remove the uploaded files, so nothing was deleted. Please try again.");
        return setBusy(false);
      }
    }
    const { error: deleteError } = await supabase.from("cases").delete().eq("id", caseId);
    if (deleteError) {
      setError(`Could not delete the case: ${deleteError.message}`);
      return setBusy(false);
    }
    router.push("/track?deleted=1");
    router.refresh();
  }

  return (
    <Card className="border-red-200/80 bg-red-50/40">
      <h2 className="text-base font-bold text-red-950">{t("del.title")}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        {t("del.body")}
        {hasLawyer && ` ${t("del.lawyer")}`} {t("del.undone")}
      </p>
      {!confirming ? (
        <Button variant="secondary" className="mt-4 !border-red-200 !text-red-800 hover:!bg-red-50" onClick={() => setConfirming(true)}>
          {t("del.btn")}
        </Button>
      ) : (
        <div className="mt-4 flex flex-col gap-2.5">
          <Notice tone="red">{t("del.sure")}</Notice>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={remove} className="!bg-red-700 hover:!bg-red-800">
              {busy ? t("del.busy") : t("del.yes")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>{t("del.cancel")}</Button>
          </div>
          {error && <Notice tone="red">{error}</Notice>}
        </div>
      )}
    </Card>
  );
}
