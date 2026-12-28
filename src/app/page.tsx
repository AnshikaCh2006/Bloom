"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  Loader2,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import type { ContentEntry } from "@/types/bloom";
import {
  CONTENT_TYPE_STYLES,
  formatDateISO,
  formatReadableDate,
  getGreeting,
} from "@/lib/constants";
import { TaskListPanel } from "@/components/TaskListPanel";
import { DashboardNotesSection } from "@/components/DashboardNotesSection";

function detectPlatform(entry: ContentEntry): string | null {
  const hay = `${entry.idea} ${entry.description} ${entry.postedUrl ?? ""}`.toLowerCase();
  if (
    /\b(instagram|insta|ig|reel|reels|carousel)\b/.test(hay) ||
    entry.contentType === "Reel" ||
    entry.contentType === "Carousel"
  ) {
    return "Instagram";
  }
  if (/\b(facebook|fb)\b/.test(hay)) return "Facebook";
  if (/\b(linkedin|linked in)\b/.test(hay)) return "LinkedIn";
  if (/\b(youtube|yt|shorts?)\b/.test(hay)) return "YouTube";
  if (/\b(twitter|x\.com|tweet|threads?)\b/.test(hay)) return "X / Twitter";
  if (/\b(tiktok|tik tok)\b/.test(hay)) return "TikTok";
  if (/\b(pinterest|pin)\b/.test(hay)) return "Pinterest";
  return null;
}

export default function DashboardPage() {
  const { state, isHydrated, toggleContentPosted } = useBloom();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const formattedToday = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const todayIso = formatDateISO(now);

  const clientMap = useMemo(
    () => new Map(state.clients.map((c) => [c.id, c.name])),
    [state.clients]
  );

  const todaysContent = useMemo(() => {
    return state.contentEntries
      .filter((entry) => entry.date === todayIso)
      .sort((a, b) => (a.scheduledTime ?? "99:99").localeCompare(b.scheduledTime ?? "99:99"))
      .map((entry) => ({
        ...entry,
        clientName: clientMap.get(entry.clientId) ?? "Unknown Client",
        platform: detectPlatform(entry),
      }));
  }, [state.contentEntries, clientMap, todayIso]);

  const upcomingDeadlines = useMemo(() => {
    return state.contentEntries
      .filter((entry) => entry.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 8)
      .map((entry) => ({
        ...entry,
        clientName: clientMap.get(entry.clientId) ?? "Unknown Client",
      }));
  }, [state.contentEntries, clientMap, todayIso]);

  const handleTogglePosted = async (entry: ContentEntry) => {
    if (togglingId) return;
    setTogglingId(entry.id);
    try {
      await toggleContentPosted(entry.id, !entry.isPosted);
    } finally {
      setTogglingId(null);
    }
  };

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

        {/* Right Column: Today's Content + Upcoming Content Deadlines */}
        <div className="flex flex-col gap-8 min-w-0">
          {/* Compact Today's Content */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[31px] font-bold leading-tight text-[#14121d]">
                Today&apos;s Content
              </h2>
              <Link
                href="/calendar"
                className="inline-flex items-center gap-1 text-[18px] font-bold text-[#656077] hover:text-[#14121d] transition-colors"
              >
                Calendar
                <ArrowUpRight className="w-4 h-4" strokeWidth={2.2} />
              </Link>
            </div>

            <div className="rounded-[22px] border-2 border-[#FCEBB0] bg-white p-5 sm:p-6">
              {!isHydrated ? (
                <div className="h-24 rounded-[14px] bg-[#FAF9FE] animate-pulse" />
              ) : todaysContent.length === 0 ? (
                <div className="py-6 text-center space-y-1.5">
                  <CalendarClock
                    className="w-6 h-6 text-[#D69B00] mx-auto"
                    strokeWidth={1.9}
                  />
                  <p className="text-[19px] font-normal text-[#656077]">
                    No content scheduled for today.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {todaysContent.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[14px] border border-[#EAE7F2] px-4 py-3 hover:border-[#FCEBB0] transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/calendar?client=${encodeURIComponent(entry.clientId)}`}
                            className="text-[19px] font-bold text-[#14121d] leading-tight truncate hover:underline"
                          >
                            {entry.idea}
                          </Link>
                          {entry.isPosted ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#B9E85B] text-[#14121d] px-2 py-0.5 text-[12px] font-bold shrink-0">
                              <Check className="w-3 h-3" strokeWidth={2.8} />
                              Posted
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-[#FCEBB0] bg-[#FFFBE6] text-[#785700] px-2 py-0.5 text-[12px] font-bold shrink-0">
                              Pending
                            </span>
                          )}
                        </div>
                        <p className="text-[15px] font-medium text-[#656077] truncate">
                          {entry.clientName}
                          {entry.platform ? ` · ${entry.platform}` : ""}
                          {entry.scheduledTime ? ` · ${entry.scheduledTime}` : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleTogglePosted(entry)}
                        disabled={togglingId === entry.id}
                        className={`h-9 px-3 rounded-[10px] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition-colors ${
                          entry.isPosted
                            ? "border border-[#EAE7F2] bg-white text-[#656077] hover:text-[#14121d]"
                            : "bg-[#B9E85B] text-[#14121d] hover:opacity-90"
                        }`}
                      >
                        {togglingId === entry.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                        )}
                        {entry.isPosted ? "Undo" : "Mark Posted"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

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
