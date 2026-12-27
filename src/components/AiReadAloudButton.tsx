"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";

interface AiReadAloudButtonProps {
  text: string;
}

function stripMarkdownForSpeech(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Free browser / device text-to-speech button using `window.speechSynthesis`.
 * Supports Play, Pause/Resume, and Stop cleanly with zero paid voice services.
 */
export function AiReadAloudButton({ text }: AiReadAloudButtonProps) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" && "speechSynthesis" in window
    );
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!supported) return null;

  const handlePlay = () => {
    const synth = window.speechSynthesis;
    if (state === "paused") {
      synth.resume();
      setState("playing");
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
    utterance.rate = 1;
    utterance.onend = () => setState("idle");
    utterance.onerror = () => setState("idle");
    setState("playing");
    synth.speak(utterance);
  };

  const handlePause = () => {
    window.speechSynthesis.pause();
    setState("paused");
  };

  const handleStop = () => {
    window.speechSynthesis.cancel();
    setState("idle");
  };

  if (state === "idle") {
    return (
      <button
        type="button"
        onClick={handlePlay}
        title="Read aloud"
        aria-label="Read aloud"
        className="h-7 px-2.5 rounded-[8px] border border-[#EAE7F2] bg-white text-[13px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 cursor-pointer"
      >
        <Volume2 className="w-3.5 h-3.5" />
        Read
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      {state === "playing" ? (
        <button
          type="button"
          onClick={handlePause}
          title="Pause reading"
          aria-label="Pause reading"
          className="h-7 px-2 rounded-[8px] border border-[#DDD3FC] bg-[#F4F0FE] text-[13px] font-bold text-[#5B32D4] inline-flex items-center gap-1 cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5" />
          Pause
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePlay}
          title="Resume reading"
          aria-label="Resume reading"
          className="h-7 px-2 rounded-[8px] border border-[#DDD3FC] bg-[#F4F0FE] text-[13px] font-bold text-[#5B32D4] inline-flex items-center gap-1 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          Resume
        </button>
      )}
      <button
        type="button"
        onClick={handleStop}
        title="Stop reading"
        aria-label="Stop reading"
        className="h-7 px-2 rounded-[8px] border border-[#FFD1C7] bg-[#FFF2EF] text-[13px] font-bold text-[#FF684A] inline-flex items-center cursor-pointer"
      >
        <Square className="w-3 h-3 fill-current" />
      </button>
    </span>
  );
}
