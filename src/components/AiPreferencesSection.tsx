"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";

export function AiPreferencesSection() {
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [aboutMe, setAboutMe] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [preferredResponseStyle, setPreferredResponseStyle] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("user_ai_preferences")
        .select(
          "about_me, preferred_language, preferred_response_style, custom_instructions"
        )
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;
      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes("user_ai_preferences")
            ? "Run supabase/migrations/0008_brand_kits_and_ai_preferences.sql in Supabase SQL Editor to enable AI preferences."
            : error.message
        );
      } else if (data) {
        setAboutMe(data.about_me ?? "");
        setPreferredLanguage(data.preferred_language ?? "");
        setPreferredResponseStyle(data.preferred_response_style ?? "");
        setCustomInstructions(data.custom_instructions ?? "");
      }
      setLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || saving) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setErrorMsg("Please sign in to save your AI preferences.");
        return;
      }

      const { error } = await supabase.from("user_ai_preferences").upsert(
        {
          user_id: user.id,
          about_me: aboutMe.trim(),
          preferred_language: preferredLanguage.trim(),
          preferred_response_style: preferredResponseStyle.trim(),
          custom_instructions: customInstructions.trim(),
        },
        { onConflict: "user_id" }
      );

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-[22px] border-2 border-[#FFD4E5] bg-white p-6 space-y-5">
      <div>
        <h2 className="text-[29px] font-bold text-[#14121d] flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-[#7547F5]" strokeWidth={2.1} />
          Bloom AI Preferences
        </h2>
        <p className="text-[18px] font-normal text-[#656077] mt-0.5">
          Applied across both General AI and client-specific conversations.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-[14px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-2.5 text-[15px] font-semibold text-[#9F2912]">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="py-6 flex items-center gap-2 text-[#656077]">
          <Loader2 className="w-4 h-4 text-[#7547F5] animate-spin" />
          <span className="text-[17px]">Loading AI preferences...</span>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-[17px] font-bold text-[#14121d] mb-1">
              About me
            </label>
            <textarea
              rows={2}
              value={aboutMe}
              onChange={(e) => setAboutMe(e.target.value)}
              placeholder="e.g., I'm a freelance social media manager working with cafés and D2C brands."
              className="w-full rounded-[14px] border border-[#EAE7F2] px-4 py-2.5 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[17px] font-bold text-[#14121d] mb-1">
                Preferred language
              </label>
              <input
                type="text"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                placeholder="e.g., English, Hinglish, Hindi"
                className="w-full h-12 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[17px] font-bold text-[#14121d] mb-1">
                Preferred response style
              </label>
              <input
                type="text"
                value={preferredResponseStyle}
                onChange={(e) => setPreferredResponseStyle(e.target.value)}
                placeholder="e.g., Concise bullet points, creative & punchy"
                className="w-full h-12 rounded-[14px] border border-[#EAE7F2] px-4 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[17px] font-bold text-[#14121d] mb-1">
              Custom instructions
            </label>
            <textarea
              rows={3}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g., Always suggest 1 strong hook first. Avoid overly corporate phrasing."
              className="w-full rounded-[14px] border border-[#EAE7F2] px-4 py-2.5 text-[18px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="h-12 px-5 rounded-[14px] bg-[#7547F5] text-white text-[18px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saved ? (
                <>
                  <Check className="w-4 h-4" strokeWidth={2.5} />
                  Saved
                </>
              ) : saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Preferences"
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
