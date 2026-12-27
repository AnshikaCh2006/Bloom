"use client";

import React from "react";
import { useBloom } from "@/context/BloomContext";
import { NotesLibraryView } from "@/components/NotesLibraryView";

export default function NotesPage() {
  const { isHydrated } = useBloom();

  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
          Notes
        </h1>
        <p className="text-[21px] font-normal text-[#656077] mt-1">
          Hybrid notebooks combining rich text, sketches, and separate A4 pages.
        </p>
      </header>

      {isHydrated ? (
        <NotesLibraryView />
      ) : (
        <div className="h-64 rounded-[22px] border-2 border-[#DDD3FC] bg-white" />
      )}
    </div>
  );
}
