"use client";

import { useEffect } from "react";
import { createClient } from "@/utils/supabase/client";

/**
 * Records that a lawyer opened this case (and its contact details, if it is
 * theirs) so the family can see who looked. The database function checks the
 * caller and ignores repeats within 30 minutes.
 */
export default function ViewLogger({ caseId, mine }: { caseId: string; mine: boolean }) {
  useEffect(() => {
    const supabase = createClient();
    void supabase.rpc("log_case_view", { p_case: caseId, p_action: "viewed_case" });
    if (mine) void supabase.rpc("log_case_view", { p_case: caseId, p_action: "viewed_contact" });
  }, [caseId, mine]);
  return null;
}
