import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { createClient } from "@/lib/supabase/client";

export const NATIVE_OAUTH_REDIRECT = "com.bloom.app://auth/callback";

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Initiates Google OAuth securely using PKCE on both web and native Android:
 * - Web browser: standard Supabase PKCE redirect (unchanged).
 * - Android Capacitor app: generates the PKCE auth URL inside the WebView
 *   (storing `code_verifier` in WebView cookies) and opens it in the external
 *   system browser with deep-link redirect `com.bloom.app://auth/callback`.
 *
 * Never passes access tokens or refresh tokens in deep-link URLs.
 */
export async function startGoogleOAuth(options?: {
  onBrowserClosed?: () => void;
}): Promise<{ error: string | null }> {
  const supabase = createClient();

  if (isNativeApp()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: NATIVE_OAUTH_REDIRECT,
        skipBrowserRedirect: true,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });

    if (error || !data?.url) {
      return {
        error:
          error?.message ?? "Could not start Google sign-in in external browser.",
      };
    }

    // If the user dismisses/cancels Chrome Custom Tabs manually, allow the UI to reset
    if (options?.onBrowserClosed) {
      const handle = await Browser.addListener("browserFinished", () => {
        options.onBrowserClosed?.();
        void handle.remove();
      });
    }

    await Browser.open({ url: data.url });
    return { error: null };
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        access_type: "offline",
        prompt: "select_account",
      },
    },
  });

  return { error: error ? error.message : null };
}
