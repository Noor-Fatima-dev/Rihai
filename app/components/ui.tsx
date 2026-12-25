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
  // A caller's own background or border colour replaces the default; otherwise
  // both utilities are on the element and the stylesheet order decides.
  const ownBg = /(^|\s)!?bg-/.test(className);
  const ownBorder = /(^|\s)!?border-(amber|sky|emerald|red|stone|brand|white|line)/.test(className);
  return (
    <section className={`rounded-xl border ${ownBorder ? "" : "border-line"} ${ownBg ? "" : "bg-white"} p-5 shadow-sm ${className}`}>
      {children}
    </section>
  );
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
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[tone]}`}>{children}</span>;
}

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <main className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-2xl"} flex-1 px-4 py-8`}>{children}</main>;
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "blue"; children: ReactNode }) {
  const style = { amber: "bg-amber-50 border-amber-200", red: "bg-red-50 border-red-200 text-red-800", blue: "bg-sky-50 border-sky-200" };
  return (
    <div role={tone === "red" ? "alert" : undefined} className={`rounded-lg border p-3 text-sm ${style[tone]}`}>
      {children}
    </div>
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
  extra,
  noDefault = false,
}: {
  name: string;
  label: string;
  hint?: string;
  options: [value: string, text: string][];
  defaultValue?: string;
  /** Buttons shown under the question, such as Listen and Speak. */
  extra?: ReactNode;
  /** Start with nothing chosen, so "not answered" can be told apart from "Don't know". */
  noDefault?: boolean;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {extra && <div className="mt-2 flex flex-col items-start gap-2">{extra}</div>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(([value, text]) => (
          <label key={value} className="cursor-pointer">
            <input type="radio" name={name} value={value} defaultChecked={!noDefault && value === defaultValue} className="peer sr-only" />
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
