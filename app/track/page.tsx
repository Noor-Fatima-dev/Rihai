import { Suspense } from "react";
import Link from "next/link";
import { createServerSupabase } from "@/utils/supabase/server";
import { STATUS_LABEL } from "@/lib/cases.ts";
import { Badge, Card, Notice, Page } from "@/app/components/ui";
import ClaimForm from "./ClaimForm";

export default function TrackPage({ searchParams }: PageProps<"/track">) {
  return (
    <Page>
      <Suspense fallback={null}>
        <DeletedNotice searchParams={searchParams} />
      </Suspense>
      <h1 className="text-2xl font-bold">Open my case</h1>
      <p className="mt-1 mb-5 text-muted">
        Enter the case code you were given and the phone number you used when you submitted it.
      </p>
      <Card>
        <ClaimForm />
      </Card>
      <Suspense fallback={null}>
        <MyCases />
      </Suspense>
    </Page>
  );
}

async function MyCases() {
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: cases } = await supabase
    .from("cases")
    .select("id, person_name, status, tracking_code, created_at")
    .eq("created_by", auth.user.id)
    .order("created_at", { ascending: false });
  if (!cases || cases.length === 0) return null;

  return (
    <section className="mt-8">
      <h2 className="font-semibold">Cases on this device</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {cases.map((c) => (
          <li key={c.id}>
            <Link href={`/case/${c.id}`} className="block rounded-xl border border-line bg-white p-4 hover:bg-brand-soft/40">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold" dir="auto">{c.person_name}</span>
                <Badge tone={c.status === "lawyer_assigned" ? "green" : "blue"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
              </div>
              <p className="text-sm text-muted">{c.tracking_code}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function DeletedNotice({ searchParams }: { searchParams: Promise<{ deleted?: string | string[] }> }) {
  if ((await searchParams).deleted !== "1") return null;
  return (
    <div className="mb-5">
      <Notice tone="blue">Your case, files and messages have been permanently deleted.</Notice>
    </div>
  );
}
