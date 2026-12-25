/** A yes / no / don't know answer. "Don't know" is saved as null, never guessed. */
export function tri(value: FormDataEntryValue | null): boolean | null {
  if (value === "yes") return true;
  if (value === "no") return false;
  return null;
}

export function text(value: FormDataEntryValue | null): string | null {
  const s = typeof value === "string" ? value.trim() : "";
  return s === "" ? null : s;
}

/** The form value for a stored boolean. */
export function triValue(v: boolean | null): string {
  return v === true ? "yes" : v === false ? "no" : "";
}

/** Split "302/34 PPC, 324 PPC" at commas into entries; the reader splits further. */
export function splitSections(value: string | null): string[] {
  return (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}
