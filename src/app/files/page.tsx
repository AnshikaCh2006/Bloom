"use client";

import React from "react";
import { useBloom } from "@/context/BloomContext";
import { FileLibraryView } from "@/components/FileLibraryView";

export default function FilesPage() {
  const { isHydrated } = useBloom();

  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
          File Library
        </h1>
        <p className="text-[21px] font-normal text-[#656077] mt-1">
          Organize brand assets in colour-coded client folders and subfolders.
        </p>
      </header>

      {isHydrated ? (
        <FileLibraryView />
      ) : (
        <div className="h-64 rounded-[22px] border-2 border-[#FCEBB0] bg-white" />
      )}
    </div>
  );
}
