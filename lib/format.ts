// One way of showing dates everywhere. Pakistan time is used explicitly so the
// server and the browser always agree (no mismatch between the two).

type Lang = "en" | "ur";
const TZ = "Asia/Karachi";

const locale = (lang: Lang) => (lang === "ur" ? "ur-PK" : "en-GB");

/** "25 Dec 2026" */
export function formatDate(iso: string, lang: Lang = "en"): string {
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).format(new Date(iso));
}

/** "25 Dec 2026, 14:05" */
export function formatDateTime(iso: string, lang: Lang = "en"): string {
  return new Intl.DateTimeFormat(locale(lang), {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ,
  }).format(new Date(iso));
}
