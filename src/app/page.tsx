"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import {
  CONTENT_TYPE_STYLES,
  formatDateISO,
  formatReadableDate,
  getGreeting,
} from "@/lib/constants";
import { TaskListPanel } from "@/components/TaskListPanel";
import { DashboardNotesSection } from "@/components/DashboardNotesSection";

export default function DashboardPage() {
  const { state, isHydrated } = useBloom();

  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const formattedToday = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const todayIso = formatDateISO(now);

  const upcomingDeadlines = useMemo(() => {
    const clientMap = new Map(state.clients.map((c) => [c.id, c.name]));
    return state.contentEntries
      .filter((entry) => entry.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8)
      .map((entry) => ({
        ...entry,
        clientName: clientMap.get(entry.clientId) ?? "Unknown Client",
      }));
  }, [state.contentEntries, state.clients, todayIso]);

  const firstName =
    state.profile.name && state.profile.name !== "Bloom Member"
      ? state.profile.name.split(" ")[0]
      : "";

  return (
    <div className="space-y-10">
      {/* Minimal Personalized Greeting & Date */}
      <header className="space-y-1">
        <h1 className="text-[46px] sm:text-[56px] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#14121d]">
          {greeting}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="text-[22px] sm:text-[24px] font-normal text-[#656077]">
          {formattedToday}
        </p>
      </header>

      {/* Two Independent Equal-Width Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Personal To-Do + My Notes */}
        <div className="flex flex-col gap-8 min-w-0">
          {/* Personal To-Do List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[31px] font-bold leading-tight text-[#14121d]">
                Personal To-Do
              </h2>
              <Link
                href="/todos"
                className="inline-flex items-center gap-1 text-[18px] font-bold text-[#656077] hover:text-[#14121d] transition-colors"
              >
                Open list
                <ArrowUpRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>

            {isHydrated ? (
              <TaskListPanel
                listId="personal"
                placeholder="Add a personal task..."
                emptyMessage="Nothing on your personal list yet."
                borderColor="#DCF0B4"
                accentColor="#B9E85B"
                compact
              />
            ) : (
              <div className="h-44 rounded-[22px] border-2 border-[#DCF0B4] bg-white" />
            )}
          </section>

          {/* My Notes */}
          {isHydrated ? (
            <DashboardNotesSection />
          ) : (
            <div className="h-56 rounded-[22px] border-2 border-[#DDD3FC] bg-white" />
          )}
        </div>

        {/* Right Column: Upcoming Content Deadlines */}
        <div className="flex flex-col gap-8 min-w-0">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[31px] font-bold leading-tight text-[#14121d]">
                Upcoming Deadlines
              </h2>
              <Link
                href="/calendar"
                className="inline-flex items-center gap-1 text-[18px] font-bold text-[#656077] hover:text-[#14121d] transition-colors"
              >
                Calendar
                <ArrowUpRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>

            <div className="rounded-[22px] border-2 border-[#FFD4E5] bg-white p-5 sm:p-6">
              {upcomingDeadlines.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <CalendarDays
                    className="w-7 h-7 text-[#FF85B3] mx-auto"
                    strokeWidth={1.8}
                  />
                  <p className="text-[20px] font-normal text-[#656077]">
                    No upcoming content deadlines scheduled yet.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {upcomingDeadlines.map((entry) => {
                    const style = CONTENT_TYPE_STYLES[entry.contentType];
                    return (
                      <li key={entry.id}>
                        <Link
                          href={`/calendar?client=${encodeURIComponent(entry.clientId)}`}
                          className="flex items-start justify-between gap-3 rounded-[14px] border border-[#EAE7F2] px-4 py-3 hover:border-[#FFD4E5] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-[21px] font-bold text-[#14121d] leading-tight truncate">
                              {entry.idea}
                            </p>
                            <p className="text-[17px] font-medium text-[#656077] mt-0.5 truncate">
                              {entry.clientName} · {formatReadableDate(entry.date)}
                            </p>
                          </div>
                          <span
                            className="shrink-0 rounded-full px-3 py-0.5 text-[16px] font-bold"
                            style={{
                              backgroundColor: style.bg,
                              color: style.text,
                            }}
                          >
                            {entry.contentType}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
