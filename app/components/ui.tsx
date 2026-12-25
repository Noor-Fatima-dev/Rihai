import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

const BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 font-semibold transition disabled:opacity-50";
const VARIANT = {
  primary: "bg-brand text-white hover:bg-brand-dark",
  secondary: "border border-line bg-white text-foreground hover:bg-brand-soft",
  ghost: "text-brand hover:underline px-2",
} as const;

type Variant = keyof typeof VARIANT;

export function Button({ variant = "primary", className = "", ...rest }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${BUTTON} ${VARIANT[variant]} ${className}`} {...rest} />;
}

export function LinkButton({ variant = "primary", className = "", ...rest }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BUTTON} ${VARIANT[variant]} ${className}`} {...rest} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-white p-5 shadow-sm ${className}`}>{children}</section>;
}

const TONE = {
  neutral: "bg-stone-100 text-stone-700",
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  orange: "bg-orange-100 text-orange-800",
  blue: "bg-sky-100 text-sky-800",
} as const;

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[tone]}`}>{children}</span>;
}

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-2xl"} flex-1 px-4 py-8`}>{children}</main>;
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "blue"; children: ReactNode }) {
  const style = { amber: "bg-amber-50 border-amber-200", red: "bg-red-50 border-red-200 text-red-800", blue: "bg-sky-50 border-sky-200" };
  return <div className={`rounded-lg border p-3 text-sm ${style[tone]}`}>{children}</div>;
}

const STEPS = ["FIR", "Check", "Details", "Summary"] as const;
export type FamilyStep = (typeof STEPS)[number];

/** Progress through the family flow. */
export function Steps({ current }: { current: FamilyStep }) {
  const at = STEPS.indexOf(current);
  return (
    <ol className="mb-6 flex items-center gap-2 text-sm" aria-label="Progress">
      {STEPS.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2" aria-current={i === at ? "step" : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              i < at ? "bg-brand text-white" : i === at ? "border-2 border-brand text-brand" : "border border-line text-muted"
            }`}
          >
            {i < at ? "✓" : i + 1}
          </span>
          <span className={i === at ? "font-semibold" : "text-muted"}>{label}</span>
          {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" />}
        </li>
      ))}
    </ol>
  );
}

export const inputClass =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 focus:border-brand";

/** Yes / No / Don't know as three large buttons. "Don't know" is saved as null. */
export function Choice({
  name,
  label,
  hint,
  options,
  defaultValue = "",
}: {
  name: string;
  label: string;
  hint?: string;
  options: [value: string, text: string][];
  defaultValue?: string;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([value, text]) => (
          <label key={value} className="cursor-pointer">
            <input type="radio" name={name} value={value} defaultChecked={value === defaultValue} className="peer sr-only" />
            <span className="block rounded-lg border border-line bg-white px-4 py-2.5 peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2">
              {text}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const YES_NO_UNKNOWN: [string, string][] = [
  ["yes", "Yes"],
  ["no", "No"],
  ["", "Don't know"],
];
