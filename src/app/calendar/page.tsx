"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useBloom } from "@/context/BloomContext";
import { ContentCalendarView } from "@/components/ContentCalendarView";

function CalendarPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state, isHydrated } = useBloom();
  const urlClient = searchParams.get("client") ?? "";

  const [selectedClientId, setSelectedClientId] = useState<string>(
    urlClient || "all"
  );

  useEffect(() => {
    if (urlClient === "all") {
      setSelectedClientId("all");
    } else if (urlClient && state.clients.some((c) => c.id === urlClient)) {
      setSelectedClientId(urlClient);
    } else if (
      selectedClientId !== "all" &&
      state.clients.length > 0 &&
      !state.clients.some((c) => c.id === selectedClientId)
    ) {
      setSelectedClientId("all");
    }
  }, [urlClient, state.clients, selectedClientId]);

  const handleClientChange = (clientId: string) => {
    setSelectedClientId(clientId);
    if (clientId === "all") {
      router.replace("/calendar", { scroll: false });
    } else {
      router.replace(`/calendar?client=${encodeURIComponent(clientId)}`, {
        scroll: false,
      });
    }
  };

  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.04] tracking-[-0.03em] text-[#14121d]">
          Content Calendar
        </h1>
        <p className="text-[21px] font-normal text-[#656077] mt-1">
          Click any date to view, add, edit, or delete scheduled content entries.
        </p>
      </header>

      {isHydrated ? (
        <ContentCalendarView
          selectedClientId={selectedClientId}
          onClientChange={handleClientChange}
        />
      ) : (
        <div className="h-[520px] rounded-[22px] border-2 border-[#FFD4E5] bg-white" />
      )}
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-7">
          <div className="h-16 w-72 rounded-[14px] bg-[#F9F8FC]" />
          <div className="h-[520px] rounded-[22px] border-2 border-[#FFD4E5] bg-white" />
        </div>
      }
    >
      <CalendarPageInner />
    </Suspense>
  );
}
