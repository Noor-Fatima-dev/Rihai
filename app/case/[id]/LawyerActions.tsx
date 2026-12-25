"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Button, Notice } from "@/app/components/ui";

interface Props {
  caseId: string;
  lawyerId: string;
  unassigned: boolean;
  mine: boolean;
  status: string;
  hasPhone: boolean;
}

/** Take an unassigned case, or move one of your own cases forward. */
export default function LawyerActions({ caseId, lawyerId, unassigned, mine, status, hasPhone }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function update(changes: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const { data, error: err } = await createClient().from("cases").update(changes).eq("id", caseId).select("id");
    if (err || !data || data.length === 0) {
      setError(err?.message ?? "Could not update. Someone else may have taken this case.");
      setBusy(false);
      return;
    }
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {unassigned && (
          <Button disabled={busy || !hasPhone} onClick={() => update({ assigned_lawyer: lawyerId, status: "lawyer_assigned" })}>
            Take this case
          </Button>
        )}
        {mine && status === "lawyer_assigned" && (
          <Button variant="secondary" disabled={busy} onClick={() => update({ status: "action_filed" })}>
            Mark action filed
          </Button>
        )}
        {mine && status !== "closed" && (
          <Button variant="secondary" disabled={busy} onClick={() => update({ status: "closed" })}>
            Close case
          </Button>
        )}
      </div>
      {unassigned && !hasPhone && (
        <Notice tone="amber">
          Add your name and phone number first, so the family can reach you.{" "}
          <Link href="/lawyer/profile" className="font-semibold underline">Set up my profile</Link>
        </Notice>
      )}
      {!unassigned && !mine && <p className="text-sm text-muted">Another lawyer has this case.</p>}
      {error && <Notice tone="red">{error}</Notice>}
    </div>
  );
}
