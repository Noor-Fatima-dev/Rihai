import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Supabase client for Server Components, Server Functions and Route Handlers. */
export const createClient = (cookieStore: Awaited<ReturnType<typeof cookies>>) => {
  return createServerClient(supabaseUrl!, supabaseKey!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies can't be set.
          // Safe to ignore: proxy.ts refreshes the session on every request.
        }
      },
    },
  });
};

/**
 * Supabase client for Server Components. Awaits io() first because the auth
 * library reads the clock to check whether a session has expired; Cache
 * Components requires that to happen at request time, not during prerender.
 */
export async function createServerSupabase() {
  await io();
  return createClient(await cookies());
}
