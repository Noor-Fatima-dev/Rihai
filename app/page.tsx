import { Card, LinkButton } from "@/app/components/ui";
import { T } from "@/app/components/I18n";

const STEPS = [
  ["home.s1.t", "home.s1.b"],
  ["home.s2.t", "home.s2.b"],
  ["home.s3.t", "home.s3.b"],
  ["home.s4.t", "home.s4.b"],
] as const;

const TRUST = [
  ["home.t1.t", "home.t1.b"],
  ["home.t2.t", "home.t2.b"],
  ["home.t3.t", "home.t3.b"],
] as const;

export default function Home() {
  return (
    <main className="flex-1">
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <p lang="ur" className="text-2xl text-white/80">رہائی</p>
          <h1 className="mt-2 max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">
            <T k="home.title" />
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-white/85">
            <T k="home.body" />
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <LinkButton href="/case/new" variant="secondary" className="!border-white !bg-white text-brand sm:order-first">
              <T k="home.cta.submit" />
            </LinkButton>
            <LinkButton href="/track" variant="ghost" className="!border !border-white/40 !text-white">
              <T k="home.cta.track" />
            </LinkButton>
            <LinkButton href="/lawyer" variant="ghost" className="!border !border-white/40 !text-white">
              <T k="home.cta.lawyer" />
            </LinkButton>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">
          <T k="home.how" />
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <Card className="h-full">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">{i + 1}</span>
                <h3 className="mt-3 font-semibold"><T k={title} /></h3>
                <p className="mt-1 text-sm text-muted"><T k={body} /></p>
              </Card>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {TRUST.map(([title, body]) => (
            <div key={title} className="border-s-4 border-brand ps-4">
              <h3 className="font-semibold"><T k={title} /></h3>
              <p className="text-sm text-muted"><T k={body} /></p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm">
          <LinkButton href="/how-it-works" variant="ghost" className="!px-0">
            How we use AI and your data, and what is built so far →
          </LinkButton>
        </p>
      </section>
    </main>
  );
}
