import Link from "next/link";
import CaseForm from "./CaseForm";

export default function NewCasePage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10">
      <Link href="/" className="text-sm text-slate-500">
        ← Back
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Submit a case</h1>
      <p className="mt-1 mb-6 text-slate-600">
        Fill in what you know. If you are not sure about something, choose &quot;Don&apos;t
        know&quot;. A lawyer will check every detail.
      </p>
      <CaseForm />
    </main>
  );
}
