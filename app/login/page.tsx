import Link from "next/link";
import LoginForm from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <Link href="/" className="text-sm text-slate-500">
        ← Back
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-semibold">Lawyer sign in</h1>
      <LoginForm />
      <p className="mt-4 text-sm text-slate-500">
        Lawyer accounts are created by the Rihai team.
      </p>
    </main>
  );
}
