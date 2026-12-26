"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { BloomLogo } from "@/components/BloomLogo";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) {
        setErrorMessage(error.message);
        setSubmitting(false);
        return;
      }
      setSent(true);
      setSubmitting(false);
    } catch {
      setErrorMessage("Could not send reset email. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(3rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[420px] rounded-[22px] border-2 border-[#DDD3FC] bg-white p-8 sm:p-10 space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <BloomLogo size={46} showWordmark={false} />
          <div className="space-y-0.5">
            <h1 className="text-[38px] font-extrabold leading-none tracking-[-0.03em] text-[#14121d]">
              Forgot Password
            </h1>
            <p className="text-[18px] font-normal text-[#656077]">
              Enter your email to receive a reset link.
            </p>
          </div>
        </div>

        {sent ? (
          <div className="space-y-5 text-center py-2">
            <div className="w-12 h-12 rounded-full bg-[#F6FCEE] border-2 border-[#DCF0B4] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-[#5A8500]" strokeWidth={2.2} />
            </div>
            <p className="text-[17px] font-normal text-[#656077] leading-snug">
              If an account exists for{" "}
              <strong className="text-[#14121d]">{email.trim()}</strong>, we&apos;ve sent a password reset link.
            </p>
            <Link
              href="/login"
              className="w-full h-12 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center hover:opacity-90 transition-opacity"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-[17px] font-bold text-[#14121d]"
              >
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
              />
            </div>

            {errorMessage && (
              <p className="rounded-[12px] border border-[#FFD1C7] bg-[#FFF2EF] px-3.5 py-2.5 text-[16px] font-semibold leading-snug text-[#B93218]">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting && (
                <Loader2 className="w-[18px] h-[18px] animate-spin" strokeWidth={2.4} />
              )}
              {submitting ? "Sending link..." : "Send Reset Link"}
            </button>

            <p className="text-center text-[17px] font-normal text-[#656077] pt-1">
              Remembered it?{" "}
              <Link
                href="/login"
                className="font-bold text-[#7547F5] hover:underline"
              >
                Sign In
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
