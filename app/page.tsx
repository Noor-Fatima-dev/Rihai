import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-4 py-16">
      <div>
        <h1 className="text-4xl font-semibold">Rihai</h1>
        <p className="mt-3 text-lg text-slate-600">
          Help for families of people awaiting trial. Upload the FIR, understand the case in simple
          words, and get connected to a legal aid lawyer.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <Link
          href="/case/new"
          className="rounded bg-emerald-700 px-4 py-3 text-center font-medium text-white"
        >
          I am a family member or volunteer: submit a case
        </Link>
        <Link href="/login" className="rounded border border-slate-300 px-4 py-3 text-center font-medium">
          I am a lawyer: sign in
        </Link>
      </div>
    </main>
  );
}
