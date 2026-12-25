"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Button } from "@/app/components/ui";

/**
 * Take a case straight from the list. It asks first, because taking a case
 * tells the family a lawyer has accepted. Afterwards the lawyer lands on the
 * case page, where the family's contact details and messages are.
 */
export default function TakeCaseButton({ caseId, lawyerId, hasPhone }: { caseId: string; lawyerId: string; hasPhone: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!hasPhone) {
    return (
      <Link href="/lawyer/profile" className="text-xs font-medium text-amber-800 underline">
        Add your phone number first
      </Link>
    );
  }

  async function take() {
    if (!window.confirm("Take this case? The family will be told a lawyer has accepted, and you will get their contact details.")) return;
    setBusy(true);
    setError(null);
    const { data, error: err } = await createClient()
      .from("cases")
      .update({ assigned_lawyer: lawyerId, status: "lawyer_assigned" })
      .eq("id", caseId)
      .select("id");
    if (err || !data || data.length === 0) {
      setError("Someone else may have taken this case.");
      setBusy(false);
      router.refresh();
      return;
    }
    router.push(`/case/${caseId}`);
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" onClick={take} disabled={busy} className="!px-3 !py-1.5 !text-sm">
        {busy ? "Taking…" : "Take case"}
      </Button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
