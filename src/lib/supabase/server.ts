import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

/** Per-request client bound to the signed-in user's session cookies (RLS applies). */
export function sessionClient() {
  const env = publicEnv();
  const store = cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* called from a Server Component */ }
      },
    },
  });
}

/** Returns the authenticated user id from the session, verified with Supabase Auth. */
export async function requireUserId(): Promise<string> {
  const { data, error } = await sessionClient().auth.getUser();
  if (error || !data.user) throw new Response("Unauthorized", { status: 401 });
  return data.user.id;
}
