import type { Metadata } from "next";
import { Card, Page } from "@/app/components/ui";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Lawyer sign in" };

export default function LoginPage() {
  return (
    <Page>
      <div className="mx-auto max-w-sm">
        <h1 className="text-2xl font-bold">Lawyer sign in</h1>
        <p className="mt-1 mb-5 text-muted">See cases ranked by urgency and take one up.</p>
        <Card>
          <LoginForm />
        </Card>
        <p className="mt-4 text-sm text-muted">Lawyer accounts are created by the Rihai team.</p>
      </div>
    </Page>
  );
}
