"use client";

import React from "react";
import { useBloom } from "@/context/BloomContext";
import { BloomAiWorkspace } from "@/components/BloomAiWorkspace";

export default function BloomAiPage() {
  const { isHydrated } = useBloom();

  return isHydrated ? (
    <BloomAiWorkspace />
  ) : (
    <div className="h-[calc(100dvh-184px)] md:h-[calc(100dvh-72px)] min-h-[540px] rounded-[22px] border-2 border-[#DDD3FC] bg-white" />
  );
}
