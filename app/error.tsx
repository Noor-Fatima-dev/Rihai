"use client";

import { Button, Card, LinkButton, Page } from "@/app/components/ui";
import { T } from "@/app/components/I18n";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Page>
      <Card className="mt-8 text-center">
        <h1 className="text-2xl font-bold"><T k="err.title" /></h1>
        <p className="mx-auto mt-2 max-w-md text-muted"><T k="err.body" /></p>
        {error.digest && <p className="mt-2 text-xs text-muted" dir="ltr">Ref: {error.digest}</p>}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button onClick={reset}><T k="review.retry" /></Button>
          <LinkButton href="/" variant="secondary"><T k="nf.home" /></LinkButton>
        </div>
      </Card>
    </Page>
  );
}
