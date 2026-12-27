"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Palette, Plus, Save, X } from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/types";

interface ClientBrandKitViewProps {
  clientId: string;
  clientName: string;
}

interface BrandKitForm {
  businessDescription: string;
  industry: string;
  productsServices: string;
  targetAudience: string;
  brandPersonality: string;
  toneOfVoice: string;
  brandColors: string[];
  brandTypography: string;
  preferredContentStyles: string;
  socialHandles: string;
  website: string;
  competitors: string;
  wordsToAvoid: string;
  customAiInstructions: string;
}

const EMPTY_FORM: BrandKitForm = {
  businessDescription: "",
  industry: "",
  productsServices: "",
  targetAudience: "",
  brandPersonality: "",
  toneOfVoice: "",
  brandColors: [],
  brandTypography: "",
  preferredContentStyles: "",
  socialHandles: "",
  website: "",
  competitors: "",
  wordsToAvoid: "",
  customAiInstructions: "",
};

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function ClientBrandKitView({
  clientId,
  clientName,
}: ClientBrandKitViewProps) {
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [form, setForm] = useState<BrandKitForm>(EMPTY_FORM);
  const [newColor, setNewColor] = useState("#7547F5");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from("client_brand_kits")
        .select(
          "business_description, industry, products_services, target_audience, brand_personality, tone_of_voice, brand_colors, brand_typography, preferred_content_styles, social_handles, website, competitors, words_to_avoid, custom_ai_instructions"
        )
        .eq("client_id", clientId)
        .maybeSingle();

      if (cancelled) return;
      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes("client_brand_kits")
            ? "Run supabase/migrations/0008_brand_kits_and_ai_preferences.sql in Supabase SQL Editor to enable Brand Kits."
            : error.message
        );
        setLoading(false);
        return;
      }

      if (data) {
        const colors = Array.isArray(data.brand_colors)
          ? (data.brand_colors as unknown[]).filter(
              (c): c is string => typeof c === "string" && HEX_PATTERN.test(c)
            )
          : [];
        setForm({
          businessDescription: data.business_description ?? "",
          industry: data.industry ?? "",
          productsServices: data.products_services ?? "",
          targetAudience: data.target_audience ?? "",
          brandPersonality: data.brand_personality ?? "",
          toneOfVoice: data.tone_of_voice ?? "",
          brandColors: colors,
          brandTypography: data.brand_typography ?? "",
          preferredContentStyles: data.preferred_content_styles ?? "",
          socialHandles: data.social_handles ?? "",
          website: data.website ?? "",
          competitors: data.competitors ?? "",
          wordsToAvoid: data.words_to_avoid ?? "",
          customAiInstructions: data.custom_ai_instructions ?? "",
        });
      }
      setLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase, clientId]);

  const setField = <K extends keyof BrandKitForm>(
    key: K,
    value: BrandKitForm[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddColor = () => {
    const normalized = newColor.trim().toUpperCase();
    if (!HEX_PATTERN.test(normalized)) return;
    if (form.brandColors.includes(normalized)) return;
    if (form.brandColors.length >= 12) return;
    setField("brandColors", [...form.brandColors, normalized]);
  };

  const handleRemoveColor = (hex: string) => {
    setField(
      "brandColors",
      form.brandColors.filter((c) => c !== hex)
    );
  };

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
        setErrorMsg("Please sign in to save this Brand Kit.");
        return;
      }

      const { error } = await supabase.from("client_brand_kits").upsert(
        {
          client_id: clientId,
          user_id: user.id,
          business_description: form.businessDescription.trim(),
          industry: form.industry.trim(),
          products_services: form.productsServices.trim(),
          target_audience: form.targetAudience.trim(),
          brand_personality: form.brandPersonality.trim(),
          tone_of_voice: form.toneOfVoice.trim(),
          brand_colors: form.brandColors as unknown as Json,
          brand_typography: form.brandTypography.trim(),
          preferred_content_styles: form.preferredContentStyles.trim(),
          social_handles: form.socialHandles.trim(),
          website: form.website.trim(),
          competitors: form.competitors.trim(),
          words_to_avoid: form.wordsToAvoid.trim(),
          custom_ai_instructions: form.customAiInstructions.trim(),
        },
        { onConflict: "client_id" }
      );

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-10 flex items-center justify-center gap-2.5 text-[#656077]">
        <Loader2 className="w-5 h-5 text-[#7547F5] animate-spin" />
        <span className="text-[18px] font-medium">Loading Brand Kit...</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[28px] font-bold text-[#14121d] flex items-center gap-2">
            <Palette className="w-6 h-6 text-[#7547F5]" strokeWidth={2.1} />
            {clientName} Brand Kit
          </h2>
          <p className="text-[17px] text-[#656077]">
            All fields are optional. Bloom AI uses these when Workspace Context is enabled for this client.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          {savedToast ? (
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
            <>
              <Save className="w-4 h-4" strokeWidth={2.2} />
              Save Brand Kit
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-[16px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-3 text-[16px] font-semibold text-[#9F2912]">
          {errorMsg}
        </div>
      )}

      {/* Core Identity */}
      <div className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Business description
          </label>
          <textarea
            rows={3}
            value={form.businessDescription}
            onChange={(e) => setField("businessDescription", e.target.value)}
            placeholder="What does this brand do, and what makes it stand out?"
            className="w-full rounded-[14px] border border-[#EAE7F2] px-4 py-2.5 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Industry
          </label>
          <input
            type="text"
            value={form.industry}
            onChange={(e) => setField("industry", e.target.value)}
            placeholder="e.g., Specialty coffee, skincare, SaaS"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Target audience
          </label>
          <input
            type="text"
            value={form.targetAudience}
            onChange={(e) => setField("targetAudience", e.target.value)}
            placeholder="e.g., Urban Gen-Z & millennials interested in wellness"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Products and services
          </label>
          <textarea
            rows={2}
            value={form.productsServices}
            onChange={(e) => setField("productsServices", e.target.value)}
            placeholder="Key offerings, packages, or flagship products..."
            className="w-full rounded-[14px] border border-[#EAE7F2] px-4 py-2.5 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>
      </div>

      {/* Voice, Style & Visuals */}
      <div className="rounded-[22px] border-2 border-[#FFD4E5] bg-white p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Brand personality
          </label>
          <input
            type="text"
            value={form.brandPersonality}
            onChange={(e) => setField("brandPersonality", e.target.value)}
            placeholder="e.g., Playful, confident, warm, minimalist"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Tone of voice
          </label>
          <input
            type="text"
            value={form.toneOfVoice}
            onChange={(e) => setField("toneOfVoice", e.target.value)}
            placeholder="e.g., Conversational, witty, Hinglish-friendly"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Brand typography
          </label>
          <input
            type="text"
            value={form.brandTypography}
            onChange={(e) => setField("brandTypography", e.target.value)}
            placeholder="e.g., Darker Grotesque bold headings, Inter body"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Preferred content styles
          </label>
          <input
            type="text"
            value={form.preferredContentStyles}
            onChange={(e) => setField("preferredContentStyles", e.target.value)}
            placeholder="e.g., Storytelling Reels, educational Carousels, BTS"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        {/* Brand Colors Picker */}
        <div className="md:col-span-2 space-y-2">
          <label className="block text-[16px] font-bold text-[#14121d]">
            Brand colors
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {form.brandColors.map((hex) => (
              <span
                key={hex}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7F2] bg-white pl-1.5 pr-2.5 py-1 text-[14px] font-bold text-[#14121d]"
              >
                <span
                  className="w-5 h-5 rounded-full border border-black/15"
                  style={{ backgroundColor: hex }}
                />
                {hex}
                <button
                  type="button"
                  onClick={() => handleRemoveColor(hex)}
                  aria-label={`Remove ${hex}`}
                  className="text-[#656077] hover:text-[#FF684A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}

            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7F2] bg-[#FAF9FE] px-2 py-1">
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                aria-label="Pick brand color"
                className="w-7 h-7 rounded-full border-0 bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                aria-label="Hex color value"
                className="w-20 bg-transparent text-[14px] font-bold text-[#14121d] uppercase focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddColor}
                className="h-7 px-2.5 rounded-full bg-[#7547F5] text-white text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Links, Competitors & Guardrails */}
      <div className="rounded-[22px] border-2 border-[#FCEBB0] bg-white p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Social media handles
          </label>
          <input
            type="text"
            value={form.socialHandles}
            onChange={(e) => setField("socialHandles", e.target.value)}
            placeholder="e.g., @brandname on Instagram, LinkedIn"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Website
          </label>
          <input
            type="text"
            value={form.website}
            onChange={(e) => setField("website", e.target.value)}
            placeholder="https://..."
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Competitors
          </label>
          <input
            type="text"
            value={form.competitors}
            onChange={(e) => setField("competitors", e.target.value)}
            placeholder="e.g., Competitor A, Competitor B"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Words and phrases to avoid
          </label>
          <input
            type="text"
            value={form.wordsToAvoid}
            onChange={(e) => setField("wordsToAvoid", e.target.value)}
            placeholder="e.g., cheap, hurry, synergy, excessive emojis"
            className="w-full h-11 rounded-[14px] border border-[#EAE7F2] px-4 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[16px] font-bold text-[#14121d] mb-1.5">
            Custom AI instructions
          </label>
          <textarea
            rows={3}
            value={form.customAiInstructions}
            onChange={(e) => setField("customAiInstructions", e.target.value)}
            placeholder="Any specific rules or formatting preferences Bloom AI should follow for this client..."
            className="w-full rounded-[14px] border border-[#EAE7F2] px-4 py-2.5 text-[17px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
          />
        </div>
      </div>
    </form>
  );
}
