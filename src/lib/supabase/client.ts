import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";

function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in environment variables."
    );
  }

  return { url, publishableKey };
}

/**
 * Browser Supabase client configured for SSR + PKCE flow.
 *
 * `@supabase/ssr` automatically stores the PKCE `code_verifier` and session
 * in cookies so server route handlers (`/auth/callback`) can exchange the code.
 * Uses only public/publishable keys — never exposes secret or service role keys.
 */
export function createClient() {
  const { url, publishableKey } = getSupabasePublicConfig();

  return createBrowserClient<Database>(url, publishableKey, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: true,
      autoRefreshToken: true,
    },
  });
}
