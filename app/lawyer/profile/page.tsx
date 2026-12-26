import type { Metadata } from "next";
import { Suspense } from "react";
import { createServerSupabase } from "@/utils/supabase/server";
import { Card, LinkButton, Page } from "@/app/components/ui";
import Loader from "@/app/components/Loader";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = { title: "My profile" };

export default function ProfilePage() {
  return (
    <Page>
      <h1 className="text-2xl font-bold">My profile</h1>
      <p className="mt-1 mb-5 text-muted">
        When you take a case, the family sees this name, organisation and number so they can reach you.
      </p>
      <Suspense fallback={<Loader />}>
        <Profile />
      </Suspense>
    </Page>
  );
}

async function Profile() {
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const { data: p } = auth.user
    ? await supabase.from("profiles").select("role, full_name, phone, organisation").eq("id", auth.user.id).maybeSingle()
    : { data: null };
  if (p?.role !== "lawyer") {
    return (
      <Card>
        <p>This page is for lawyers.</p>
        <LinkButton href="/login" className="mt-3">Lawyer sign in</LinkButton>
      </Card>
    );
  }
  return (
    <Card>
      <ProfileForm userId={auth.user!.id} fullName={p.full_name} phone={p.phone} organisation={p.organisation} />
    </Card>
  );
}
