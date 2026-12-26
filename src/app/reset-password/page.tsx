"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { BloomLogo } from "@/components/BloomLogo";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);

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
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMessage(error.message);
        setSubmitting(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage("Could not update password. Please request a new reset link.");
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
              Reset Password
            </h1>
            <p className="text-[18px] font-normal text-[#656077]">
              Choose a new password for your account.
            </p>
          </div>
        </div>

        <form onSubmit={handleReset} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-password"
              className="block text-[17px] font-bold text-[#14121d]"
            >
              New Password
            </label>
            <div className="relative">
              <input
                id="reset-password"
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

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm-password"
              className="block text-[17px] font-bold text-[#14121d]"
            >
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="reset-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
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
            {submitting ? "Updating password..." : "Update Password"}
          </button>

          <p className="text-center text-[17px] font-normal text-[#656077] pt-1">
            <Link
              href="/login"
              className="font-bold text-[#7547F5] hover:underline"
            >
              Back to Sign In
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
