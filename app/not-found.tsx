import { Card, LinkButton, Page } from "@/app/components/ui";
import { T } from "@/app/components/I18n";

export default function NotFound() {
  return (
    <Page>
      <Card className="mt-8 text-center">
        <p className="text-5xl font-bold text-brand" aria-hidden>404</p>
        <h1 className="mt-3 text-2xl font-bold"><T k="nf.title" /></h1>
        <p className="mx-auto mt-2 max-w-md text-muted"><T k="nf.body" /></p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <LinkButton href="/"><T k="nf.home" /></LinkButton>
          <LinkButton href="/track" variant="secondary"><T k="home.cta.track" /></LinkButton>
        </div>
      </Card>
    </Page>
  );
}
