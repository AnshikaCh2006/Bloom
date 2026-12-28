"use client";

import React, { useEffect, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { AiPreferencesSection } from "@/components/AiPreferencesSection";
import { AccountSwitcherMenu } from "@/components/AccountSwitcherMenu";

export default function SettingsPage() {
  const { state, isHydrated, updateProfileName } = useBloom();
  const [nameInput, setNameInput] = useState("");
  const [saved, setSaved] = useState(false);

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

  return (
    <div className="space-y-8 max-w-[780px]">
      <header>
        <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
          Settings
        </h1>
        <p className="text-[21px] font-normal text-[#656077] mt-1">
          Manage your profile, saved accounts, and workspace access.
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

      {/* Multi-Account Switcher & Session Controls */}
      <AccountSwitcherMenu variant="settings" />
    </div>
  );
}
