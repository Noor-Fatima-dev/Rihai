/**
 * Normalise a Pakistani phone number to digits with the country code
 * ("923001234567"). Returns null if it does not look like one. We never guess
 * digits: anything that does not fit is rejected so the person can correct it.
 */
export function normalisePkPhone(input: string): string | null {
  let d = input.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (/^3\d{9}$/.test(d)) d = "92" + d;
  return /^92\d{9,10}$/.test(d) ? d : null;
}

/** Show 923001234567 as +92 300 1234567. */
export function formatPhone(normalised: string): string {
  const m = /^92(\d{3})(\d+)$/.exec(normalised);
  return m ? `+92 ${m[1]} ${m[2]}` : normalised;
}
