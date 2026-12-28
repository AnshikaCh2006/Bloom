"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { BloomLogo } from "@/components/BloomLogo";
import { createClient } from "@/lib/supabase/client";
import { startGoogleOAuth } from "@/lib/capacitor/nativeAuth";
import {
  clearAccountLocalCaches,
  syncCurrentSessionToVault,
} from "@/lib/auth/multiAccount";

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Google sign-in was cancelled or denied. Please try again.",
  signup_disabled:
    "New registrations are currently disabled in Supabase Auth settings.",
  server_error:
    "Authentication server error. Confirm migration 0003 has been run in Supabase.",
  unexpected_failure:
    "Unexpected authentication error. Check Supabase Auth logs for details.",
  oauth_failed:
    "Google sign-in could not be completed. Verify OAuth settings in Supabase.",
  missing_code:
    "No authorization code was returned from Google sign-in. Please try again.",
  config_missing: "Supabase environment variables are missing.",
};

function resolveOAuthErrorFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const errorParam = params.get("error");
  const errorCodeParam = params.get("error_code");
  const errorDescription = params.get("error_description");

  if (!errorParam && !errorCodeParam) return null;

  if (errorCodeParam && ERROR_MESSAGES[errorCodeParam]) {
    return errorDescription
      ? `${ERROR_MESSAGES[errorCodeParam]} (${errorDescription})`
      : ERROR_MESSAGES[errorCodeParam];
  }
  if (errorParam && ERROR_MESSAGES[errorParam]) {
    return errorDescription
      ? `${ERROR_MESSAGES[errorParam]} (${errorDescription})`
      : ERROR_MESSAGES[errorParam];
  }
  if (errorDescription) return errorDescription;
  return `Sign-in failed (${errorCodeParam || errorParam}). Please try again.`;
}

function GoogleIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.57-5.17 3.57-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function isUnconfirmedEmailError(message: string): boolean {
  return message.toLowerCase().includes("email not confirmed");
}

function formatLoginError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("email not confirmed")) {
    return "Your email address is not verified yet. Send yourself a new verification link below, then sign in again.";
  }
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email address or password. Please try again.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many sign-in attempts. Please wait a moment and try again.";
  }
  return message;
}

function LoginCard() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isAddAccount, setIsAddAccount] = useState(false);
  const [isReauth, setIsReauth] = useState(false);

  // Read URL OAuth error parameters only after mount so SSR HTML and
  // the initial client render are always 100% identical (no hydration mismatch).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("addAccount") === "1") {
      setIsAddAccount(true);
    }
    if (params.get("reauth") === "1") {
      setIsReauth(true);
    }
    const prefillEmail = params.get("email");
    if (prefillEmail) {
      setEmail(prefillEmail);
    }
    const resolved = resolveOAuthErrorFromSearch(window.location.search);
    if (resolved) {
      setErrorMessage(resolved);
    }
  }, []);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleLoading) return;
    setErrorMessage(null);
    setResendSuccess(null);
    setNeedsVerification(false);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Please enter your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        if (isUnconfirmedEmailError(error.message)) {
          setNeedsVerification(true);
        }
        setErrorMessage(formatLoginError(error.message));
        setSubmitting(false);
        return;
      }
      await syncCurrentSessionToVault(supabase);
      clearAccountLocalCaches();
      window.location.href = "/";
      return;
    } catch {
      setErrorMessage("Unable to sign in right now. Please try again.");
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || resending) return;
    setErrorMessage(null);
    setResendSuccess(null);
    setResending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
        },
      });
      if (error) {
        setErrorMessage(formatLoginError(error.message));
        return;
      }
      setResendSuccess(
        `Verification link sent to ${trimmedEmail}. Check your inbox (and spam folder), click the link, then sign in.`
      );
    } catch {
      setErrorMessage("Could not send verification email. Please try again.");
    } finally {
      setResending(false);
    }
  };

  const handleGoogleContinue = async () => {
    if (googleLoading || submitting) return;
    setErrorMessage(null);
    setGoogleLoading(true);
    try {
      const { error } = await startGoogleOAuth({
        onBrowserClosed: () => setGoogleLoading(false),
      });
      if (error) {
        setErrorMessage(formatLoginError(error));
        setGoogleLoading(false);
      }
    } catch {
      setErrorMessage("Could not start Google sign-in. Please try again.");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[420px] rounded-[22px] border-2 border-[#DDD3FC] bg-white p-8 sm:p-10 space-y-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <BloomLogo size={46} showWordmark={false} />
        <div className="space-y-0.5">
          <h1 className="text-[46px] font-extrabold leading-none tracking-[-0.03em] text-[#14121d]">
            Bloom
          </h1>
          <p className="text-[19px] font-normal text-[#656077]">
            Your calm digital marketing workspace.
          </p>
        </div>
      </div>

      <form onSubmit={handleEmailSignIn} className="space-y-4">
        {isReauth ? (
          <div className="rounded-[12px] border border-[#FFC7BA] bg-[#FFF8F6] px-3.5 py-2.5 text-[15px] font-semibold text-[#9F2912]">
            Your saved session expired. Please sign in again to continue.
          </div>
        ) : isAddAccount ? (
          <div className="rounded-[12px] border border-[#DDD3FC] bg-[#F4F0FE] px-3.5 py-2.5 text-[15px] font-semibold text-[#4B27B5]">
            Add another account. Your previous account remains saved on this device.
          </div>
        ) : null}
        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-[17px] font-bold text-[#14121d]"
          >
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-[17px] font-bold text-[#14121d]"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-[16px] font-bold text-[#7547F5] hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white pl-4 pr-11 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-[8px] text-[#656077] hover:text-[#14121d] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-[18px] h-[18px]" strokeWidth={2} />
              ) : (
                <Eye className="w-[18px] h-[18px]" strokeWidth={2} />
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="space-y-2.5">
            <p className="rounded-[12px] border border-[#FFD1C7] bg-[#FFF2EF] px-3.5 py-2.5 text-[16px] font-semibold leading-snug text-[#B93218] break-words">
              {errorMessage}
            </p>
            {needsVerification && (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending || !email.trim()}
                className="w-full h-10 rounded-[12px] border-2 border-[#DDD3FC] bg-[#F4F0FE] text-[#5B32D4] text-[16px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[#EAE3FD] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {resending && (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.4} />
                )}
                {resending ? "Sending link..." : "Resend Verification Email"}
              </button>
            )}
          </div>
        )}

        {resendSuccess && (
          <p className="rounded-[12px] border border-[#DCF0B4] bg-[#F6FCEE] px-3.5 py-2.5 text-[16px] font-semibold leading-snug text-[#416607] break-words">
            {resendSuccess}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="w-full h-12 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting && (
            <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={2.4} />
          )}
          {submitting ? "Signing in..." : "Sign In"}
        </button>
      </form>

      {/* OR Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-[#EAE7F2]" />
        <span className="text-[14px] font-bold tracking-wider text-[#8C869E]">
          OR
        </span>
        <div className="flex-1 h-px bg-[#EAE7F2]" />
      </div>

      <button
        type="button"
        onClick={handleGoogleContinue}
        disabled={googleLoading || submitting}
        className="w-full h-12 rounded-[14px] border-2 border-[#EAE7F2] bg-white px-5 text-[19px] font-bold text-[#14121d] inline-flex items-center justify-center gap-3 hover:border-[#7547F5] hover:bg-[#F9F7FF] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {googleLoading ? (
          <Loader2 className="w-[19px] h-[19px] animate-spin text-[#7547F5]" strokeWidth={2.4} />
        ) : (
          <GoogleIcon />
        )}
        {googleLoading ? "Connecting to Google..." : "Continue with Google"}
      </button>

      <p className="text-center text-[17px] font-normal text-[#656077]">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="font-bold text-[#7547F5] hover:underline"
        >
          Sign Up
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <LoginCard />
    </div>
  );
}
