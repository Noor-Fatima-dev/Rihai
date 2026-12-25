"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Button, Card, Notice } from "@/app/components/ui";

/** The family's right to withdraw: removes the files first, then the case and everything linked to it. */
export default function DeleteCase({ caseId, hasLawyer }: { caseId: string; hasLawyer: boolean }) {
  const router = useRouter();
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
    <Card className="border-red-200">
      <h2 className="font-semibold">Delete this case</h2>
      <p className="mt-1 text-sm text-muted">
        This permanently removes the FIR, your details, the messages and the history.
        {hasLawyer && " The lawyer will lose access to the case."} It cannot be undone.
      </p>
      {!confirming ? (
        <Button variant="secondary" className="mt-3 !border-red-300 !text-red-800" onClick={() => setConfirming(true)}>
          Delete my case and files
        </Button>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <Notice tone="red">Are you sure? Everything about this case will be deleted for good.</Notice>
          <div className="flex gap-2">
            <Button disabled={busy} onClick={remove} className="!bg-red-700 hover:!bg-red-800">
              {busy ? "Deleting…" : "Yes, delete everything"}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
          </div>
          {error && <Notice tone="red">{error}</Notice>}
        </div>
      )}
    </Card>
  );
}
