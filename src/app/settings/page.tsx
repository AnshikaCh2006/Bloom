"use client";

import React, { useEffect, useState } from "react";
import { Check, LogOut, ShieldCheck } from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { AiPreferencesSection } from "@/components/AiPreferencesSection";

export default function SettingsPage() {
  const { state, isHydrated, updateProfileName, signOut } = useBloom();
  const [nameInput, setNameInput] = useState("");
  const [saved, setSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (isHydrated) {
      setNameInput(state.profile.name || "");
    }
  }, [isHydrated, state.profile.name]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileName(nameInput);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
  };

  return (
    <div className="space-y-8 max-w-[780px]">
      <header>
        <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
          Settings
        </h1>
        <p className="text-[21px] font-normal text-[#656077] mt-1">
          Manage your profile, session, and workspace access.
        </p>
      </header>

      {/* Profile */}
      <section className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[29px] font-bold text-[#14121d]">Profile</h2>
            {state.profile.email && (
              <p className="text-[19px] font-medium text-[#656077] mt-0.5">
                {state.profile.email}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCF0B4] bg-[#F6FCEE] px-3 py-1 text-[16px] font-bold text-[#14121d]">
            <ShieldCheck className="w-4 h-4 text-[#5A8500]" strokeWidth={2.2} />
            Authorized
          </span>
        </div>

        <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your name for the dashboard greeting"
            className="flex-1 h-12 rounded-[14px] border border-[#EAE7F2] px-4 text-[20px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
          />
          <button
            type="submit"
            className="h-12 px-5 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer shrink-0"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" strokeWidth={2.5} />
                Saved
              </>
            ) : (
              "Save Name"
            )}
          </button>
        </form>
      </section>

      {/* Bloom AI Preferences */}
      {isHydrated && <AiPreferencesSection />}

      {/* Sign Out */}
      <section className="rounded-[22px] border-2 border-[#FFD1C7] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[26px] font-bold text-[#14121d]">Session</h2>
          <p className="text-[18px] font-normal text-[#656077] mt-0.5">
            Your Google session stays active until you sign out.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="h-12 px-5 rounded-[14px] bg-[#FF684A] text-white text-[19px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-4 h-4" strokeWidth={2.2} />
          {signingOut ? "Signing out..." : "Log out"}
        </button>
      </section>
    </div>
  );
}
