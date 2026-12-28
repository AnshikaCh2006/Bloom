import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./types";

const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`)
  );
}

/**
 * Protects all application pages and API routes with Supabase Auth.
 * Every registered and verified user gets their own strictly isolated workspace
 * enforced by PostgreSQL Row Level Security (`user_id = auth.uid()`).
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Never intercept /auth/callback with getUser() before PKCE code exchange runs.
  if (pathname === "/auth/callback" || pathname.startsWith("/auth/callback/")) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return new NextResponse("Supabase environment variables are missing.", {
      status: 500,
    });
  }

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always verify session with Supabase Auth server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isApiRoute = pathname.startsWith("/api/");
  const isPublic = isPublicPath(pathname);

  // Unauthenticated access -> login (or 401 for API routes)
  if (!user) {
    if (isPublic) {
      return supabaseResponse;
    }
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }

  // Authenticated users visiting /login or /signup -> redirect to Dashboard,
  // unless explicitly adding another account or reauthenticating an expired one.
  if (pathname === "/login" || pathname === "/signup") {
    const allowAuthPage =
      request.nextUrl.searchParams.get("addAccount") === "1" ||
      request.nextUrl.searchParams.get("reauth") === "1";
    if (!allowAuthPage) {
      const dashboardUrl = request.nextUrl.clone();
      dashboardUrl.pathname = "/";
      dashboardUrl.search = "";
      const redirectResponse = NextResponse.redirect(dashboardUrl);
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie);
      });
      return redirectResponse;
    }
  }

  return supabaseResponse;
}
