"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { BloomLogo } from "@/components/BloomLogo";
import { createClient } from "@/lib/supabase/client";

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

export default function SignUpPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();

    if (!cleanName) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: cleanName,
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setSubmitting(false);
        return;
      }

      // If email confirmation is enabled, Supabase returns no active session yet
      if (!data.session) {
        setVerificationSent(true);
        setSubmitting(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Could not create your account. Please try again.");
      setSubmitting(false);
    }
  };

  const handleGoogleContinue = async () => {
    setErrorMessage(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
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
      if (error) {
        setErrorMessage(error.message);
        setGoogleLoading(false);
      }
    } catch {
      setErrorMessage("Could not start Google sign-in. Please try again.");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px] rounded-[22px] border-2 border-[#DDD3FC] bg-white p-8 sm:p-10 space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BloomLogo size={46} showWordmark={false} />
          <div className="space-y-0.5">
            <h1 className="text-[42px] font-extrabold leading-none tracking-[-0.03em] text-[#14121d]">
              Create Account
            </h1>
            <p className="text-[19px] font-normal text-[#656077]">
              Start your personal Bloom workspace.
            </p>
          </div>
        </div>

        {verificationSent ? (
          <div className="space-y-5 text-center py-2">
            <div className="w-12 h-12 rounded-full bg-[#F6FCEE] border-2 border-[#DCF0B4] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-[#5A8500]" strokeWidth={2.2} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[24px] font-bold text-[#14121d]">
                Check your email
              </h2>
              <p className="text-[17px] font-normal text-[#656077] leading-snug">
                We sent a verification link to{" "}
                <strong className="text-[#14121d]">{email.trim()}</strong>. Click it to activate your workspace.
              </p>
            </div>
            <Link
              href="/login"
              className="w-full h-12 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center hover:opacity-90 transition-opacity"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <>
            <form onSubmit={handleSignUp} className="space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="signup-name"
                  className="block text-[17px] font-bold text-[#14121d]"
                >
                  Full Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-email"
                  className="block text-[17px] font-bold text-[#14121d]"
                >
                  Email Address
                </label>
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-password"
                  className="block text-[17px] font-bold text-[#14121d]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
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

              <div className="space-y-1">
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-[17px] font-bold text-[#14121d]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white pl-4 pr-11 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-[8px] text-[#656077] hover:text-[#14121d] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-[18px] h-[18px]" strokeWidth={2} />
                    ) : (
                      <Eye className="w-[18px] h-[18px]" strokeWidth={2} />
                    )}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <p className="rounded-[12px] border border-[#FFD1C7] bg-[#FFF2EF] px-3.5 py-2.5 text-[16px] font-semibold leading-snug text-[#B93218] break-words">
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || googleLoading}
                className="w-full h-12 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-1"
              >
                {submitting ? "Creating account..." : "Sign Up"}
              </button>
            </form>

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
              <GoogleIcon />
              {googleLoading ? "Connecting to Google..." : "Continue with Google"}
            </button>

            <p className="text-center text-[17px] font-normal text-[#656077]">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-bold text-[#7547F5] hover:underline"
              >
                Sign In
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
