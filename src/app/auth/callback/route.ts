import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/types";

/**
 * Handles PKCE callbacks for:
 * - Google OAuth sign-in / sign-up
 * - Email verification links
 * - Password recovery links (`?next=/reset-password`)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const oauthError = searchParams.get("error");
  const oauthErrorCode = searchParams.get("error_code");
  const oauthErrorDescription = searchParams.get("error_description");
  const next =
    searchParams.get("next") ?? (type === "recovery" ? "/reset-password" : "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  const redirectToLogin = (
    errorCode: string,
    detail?: string | null,
    subCode?: string | null
  ) => {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", errorCode);
    if (subCode) loginUrl.searchParams.set("error_code", subCode);
    if (detail) {
      loginUrl.searchParams.set("error_description", detail.slice(0, 220));
    }
    return NextResponse.redirect(loginUrl);
  };

  if (oauthError) {
    return redirectToLogin(oauthError, oauthErrorDescription, oauthErrorCode);
  }

  if (!code) {
    return redirectToLogin("missing_code");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return redirectToLogin("config_missing");
  }

  const cookiesToApply: Array<{
    name: string;
    value: string;
    options?: Parameters<NextResponse["cookies"]["set"]>[2];
  }> = [];

  const supabase = createServerClient<Database>(url, publishableKey, {
    auth: {
      flowType: "pkce",
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach((cookie) => {
          cookiesToApply.push(cookie);
        });
      },
    },
  });

  const applyCookies = (response: NextResponse) => {
    cookiesToApply.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });
    return response;
  };

  try {
    const { data: sessionData, error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);

    if (exchangeError || !sessionData.user) {
      return applyCookies(
        redirectToLogin("oauth_failed", exchangeError?.message)
      );
    }

    return applyCookies(NextResponse.redirect(new URL(safeNext, origin)));
  } catch (err) {
    return applyCookies(
      redirectToLogin(
        "oauth_failed",
        err instanceof Error ? err.message : undefined
      )
    );
  }
}
