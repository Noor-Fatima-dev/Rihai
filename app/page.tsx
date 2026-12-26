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
      {/* Hero inspired by Rihai's deep forest-green brand identity */}
      <section className="relative overflow-hidden bg-[#0f3529] text-[#f4f3ec]">
        <div
          aria-hidden
          className="pointer-events-none absolute -end-32 -top-32 h-96 w-96 rounded-full bg-[#1a5643]/40 blur-3xl"
        />
        <div className="relative mx-auto flex w-full max-w-full flex-col justify-center px-5 py-16 sm:px-6 sm:py-24 lg:max-w-[80vw] lg:py-28">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <h1 className="text-5xl font-bold tracking-[-0.03em] text-[#f4f3ec] sm:text-7xl lg:text-8xl">
              Rihai
            </h1>
            <span
              lang="ur"
              className="text-4xl font-bold leading-relaxed text-[#f4f3ec] sm:text-6xl lg:text-7xl"
            >
              رہائی
            </span>
          </div>

          <p className="mt-4 max-w-2xl text-xl font-normal leading-snug text-[#e9ece6] sm:mt-5 sm:text-2xl lg:text-3xl">
            From a confusing FIR to a lawyer who can help.
          </p>

          <p className="mt-3 text-sm font-semibold tracking-wide text-[#d4ae48] sm:mt-4 sm:text-base">
            Understand · Confirm · Connect
          </p>

          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-white/75 sm:text-base">
            <T k="home.body" />
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row sm:flex-wrap">
            <LinkButton
              href="/case/new"
              className="!bg-[#f4f3ec] !text-[#0f3529] hover:!bg-white sm:!px-7 sm:!py-3.5"
            >
              <T k="home.cta.submit" />
            </LinkButton>
            <LinkButton
              href="/track"
              variant="ghost"
              className="!border !border-white/30 !bg-white/5 !text-[#f4f3ec] hover:!bg-white/15 sm:!px-6 sm:!py-3.5"
            >
              <T k="home.cta.track" />
            </LinkButton>
            <LinkButton
              href="/lawyer"
              variant="ghost"
              className="!border !border-[#d4ae48]/50 !text-[#e8ca74] hover:!bg-[#d4ae48]/10 sm:!px-6 sm:!py-3.5"
            >
              <T k="home.cta.lawyer" />
            </LinkButton>
          </div>
        </div>
      </section>

      {/* Bento overview filling 80vw on desktop */}
      <section className="mx-auto w-full max-w-full px-4 py-12 sm:px-6 sm:py-16 lg:max-w-[80vw]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#9d7f2a]">
              Understand · Confirm · Connect
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              <T k="home.how" />
            </h2>
          </div>
          <LinkButton href="/how-it-works" variant="ghost" className="!px-0 !text-sm">
            How we use AI &amp; your data →
          </LinkButton>
        </div>

        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <Card className="flex h-full flex-col gap-3 transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0f3529] text-sm font-bold text-[#e8ca74]">
                  {i + 1}
                </span>
                <h3 className="text-base font-bold"><T k={title} /></h3>
                <p className="text-sm leading-relaxed text-muted"><T k={body} /></p>
              </Card>
            </li>
          ))}
        </ol>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TRUST.map(([title, body]) => (
            <Card key={title} className="border-line/60 bg-white/90">
              <span className="block h-1 w-10 rounded-full bg-[#d4ae48]" aria-hidden />
              <h3 className="mt-3 text-base font-bold"><T k={title} /></h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted"><T k={body} /></p>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
