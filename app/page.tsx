import { Card, LinkButton } from "@/app/components/ui";

const STEPS = [
  ["Upload the FIR", "Take a photo of the FIR. We read it and show you what it says."],
  ["Check and add details", "You confirm what we read and answer a few simple questions."],
  ["See where the case stands", "A plain explanation of the bail position, with what is still missing."],
  ["A lawyer takes it up", "Legal aid lawyers see the most urgent cases first and review everything."],
];

export default function Home() {
  return (
    <main className="flex-1">
      <section className="bg-brand text-white">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <p lang="ur" className="text-2xl text-white/80">رہائی</p>
          <h1 className="mt-2 max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">
            Help for families of people waiting for trial.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-white/85">
            Upload the FIR, understand the case in simple words, and reach a legal aid lawyer who
            sees the most urgent cases first.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/case/new" variant="secondary" className="!border-white !bg-white text-brand">
              Submit a case
            </LinkButton>
            <LinkButton href="/track" variant="ghost" className="!text-white">
              Open my case
            </LinkButton>
            <LinkButton href="/lawyer" variant="ghost" className="!text-white">
              I am a lawyer →
            </LinkButton>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-bold">How it works</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <Card className="h-full">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft font-bold text-brand">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{body}</p>
              </Card>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            ["The computer reads, a person decides", "AI reads the FIR. You confirm every detail, and a lawyer checks it again."],
            ["Never guesses", "If something is not known, we say so and ask. Nothing is filled in by assumption."],
            ["Private by design", "Documents are stored privately. Only you and the lawyers on your case can see them."],
          ].map(([title, body]) => (
            <div key={title} className="border-l-4 border-brand pl-4">
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
