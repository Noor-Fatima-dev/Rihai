import { Suspense } from "react";
import { createServerSupabase } from "@/utils/supabase/server";
import { getLang } from "@/lib/i18n/server";
import { assessCase } from "@/lib/assessment/index.ts";
import { isExtractionResult } from "@/lib/extraction.ts";
import { toCaseFacts, todayInPakistan, type CaseRow, type ContactRow, type LawyerProfile, type MessageRow } from "@/lib/cases.ts";
import { Card, LinkButton, Page } from "@/app/components/ui";
import FamilyView from "./FamilyView";
import LawyerView from "./LawyerView";

export default function CasePage({ params }: PageProps<"/case/[id]">) {
  return (
    <Suspense
      fallback={
        <Page>
          <p className="text-muted">Loading case…</p>
        </Page>
      }
    >
      <CaseLoader params={params} />
    </Suspense>
  );
}

async function CaseLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  // Row-level security returns nothing if this user may not see the case.
  const { data: row } = await supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>();
  if (!row || !auth.user) {
    return (
      <Page>
        <Card>
          <h1 className="text-xl font-bold">This case can&apos;t be opened here</h1>
          <p className="mt-2 text-muted">
            If it is your case, use your case code and the phone number you gave to open it on this
            device. Lawyers can sign in.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <LinkButton href="/track">Open my case</LinkButton>
            <LinkButton href="/login" variant="secondary">Lawyer sign in</LinkButton>
          </div>
        </Card>
      </Page>
    );
  }

  const [{ data: profile }, { data: docs }, { data: activity }, { data: contact }, { data: lawyer }, { data: messages }, { data: views }] =
    await Promise.all([
    supabase.from("profiles").select("role, phone").eq("id", auth.user.id).maybeSingle(),
    supabase.from("documents").select("id, kind, storage_path, extracted").eq("case_id", id).order("created_at"),
    supabase.from("activity_log").select("id, user_id, action, created_at").eq("case_id", id).order("created_at"),
    // Row-level security returns the contact only to the family or the lawyer who took the case.
    supabase.from("case_contacts").select("*").eq("case_id", id).maybeSingle<ContactRow>(),
    row.assigned_lawyer
      ? supabase.from("profiles").select("id, full_name, phone, organisation").eq("id", row.assigned_lawyer).maybeSingle<LawyerProfile>()
      : Promise.resolve({ data: null }),
    supabase.from("messages").select("id, from_family, body, created_at").eq("case_id", id).order("created_at").returns<MessageRow[]>(),
    // Only the family can read the access log (database rule).
    supabase.from("access_log").select("id, action, created_at").eq("case_id", id).order("created_at"),
  ]);
  const firDoc = (docs ?? []).find((d) => d.kind === "fir" && isExtractionResult(d.extracted));
  const ai = firDoc && isExtractionResult(firDoc.extracted) ? firDoc.extracted : null;

  const files = await Promise.all(
    (docs ?? []).map(async (d) => {
      const { data } = await supabase.storage.from("case-documents").createSignedUrl(d.storage_path, 60 * 10);
      return {
        id: d.id as string,
        kind: d.kind as string,
        isPdf: (d.storage_path as string).toLowerCase().endsWith(".pdf"),
        url: data?.signedUrl ?? null,
      };
    }),
  );

  const assessment = assessCase(toCaseFacts(row), todayInPakistan());

  if (profile?.role === "lawyer") {
    return (
      <LawyerView
        row={row}
        assessment={assessment}
        files={files}
        activity={activity ?? []}
        lawyerId={auth.user.id}
        lawyerHasPhone={Boolean(profile.phone)}
        contact={contact}
        messages={messages ?? []}
        ai={ai}
      />
    );
  }
  return (
    <FamilyView
      lang={await getLang()}
      row={row}
      assessment={assessment}
      files={files}
      activity={activity ?? []}
      lawyer={lawyer}
      messages={messages ?? []}
      views={views ?? []}
      summary={ai?.fir.allegationSummary ?? ""}
    />
  );
}
