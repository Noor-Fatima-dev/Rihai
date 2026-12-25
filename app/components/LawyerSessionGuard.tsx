"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useT } from "@/app/components/I18n";
import { Button, Notice } from "@/app/components/ui";

/**
 * Family pages must not run under a lawyer's login: a case filed that way would
 * belong to the lawyer account. If this browser is signed in as a lawyer, say so
 * and offer to sign out.
 */
export default function LawyerSessionGuard() {
  const t = useT();
  const router = useRouter();
  const [isLawyer, setIsLawyer] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
      if (alive && profile?.role === "lawyer") setIsLawyer(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!isLawyer) return null;
  return (
    <div className="mb-5">
      <Notice tone="amber">
        <p>{t("guard.lawyer")}</p>
        <Button
          variant="secondary"
          className="mt-3 !px-4 !py-2"
          onClick={async () => {
            await createClient().auth.signOut();
            setIsLawyer(false);
            router.refresh();
          }}
        >
          {t("guard.signout")}
        </Button>
      </Notice>
    </div>
  );
}
