import "server-only";
import { cookies } from "next/headers";
import { isLang, type Lang } from "./strings.ts";

/** The language the visitor chose, for server components. Call inside <Suspense>. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("rihai-lang")?.value;
  return isLang(value) ? value : "en";
}
