"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import {
  TaskListPanel,
  type TaskFilterMode,
} from "@/components/TaskListPanel";

const FILTER_OPTIONS: { id: TaskFilterMode; label: string }[] = [
  { id: "all", label: "All Tasks" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "completed", label: "Completed" },
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function TodosPage() {
  const { state, isHydrated, saveQuickNote } = useBloom();
  const [selectedListId, setSelectedListId] = useState<string>("personal");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    personal: true,
  });
  const [filterMode, setFilterMode] = useState<TaskFilterMode>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [draftNote, setDraftNote] = useState<string>("");
  const [savingNote, setSavingNote] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleSection = (sectionId: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
    setSelectedListId(sectionId);
  };

  // Sync draft note when switching lists or hydrating from Supabase
  useEffect(() => {
    if (!isHydrated) return;
    setDraftNote(state.quickNotes[selectedListId] ?? "");
  }, [selectedListId, isHydrated, state.quickNotes]);

  // Cleanup pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // If the selected client is deleted, fall back to Main Personal List
  useEffect(() => {
    if (
      selectedListId !== "personal" &&
      !state.clients.some((c) => c.id === selectedListId)
    ) {
      setSelectedListId("personal");
    }
  }, [selectedListId, state.clients]);

  const activeClient = state.clients.find((c) => c.id === selectedListId);
  const todayIso = getTodayIso();
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const matchesFilter = (task: (typeof state.tasks)[number]) => {
    switch (filterMode) {
      case "today":
        return !task.completed && task.dueDate === todayIso;
      case "upcoming":
        return (
          !task.completed && Boolean(task.dueDate) && task.dueDate! > todayIso
        );
      case "overdue":
        return (
          !task.completed && Boolean(task.dueDate) && task.dueDate! < todayIso
        );
      case "completed":
        return task.completed;
      default:
        return true;
    }
  };

  // Dynamic progress calculation from actual tasks for the active list
  const { totalTasks, completedTasks, percentage } = useMemo(() => {
    const listTasks = state.tasks.filter((t) => t.listId === selectedListId);
    const total = listTasks.length;
    const completed = listTasks.filter((t) => t.completed).length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return {
      totalTasks: total,
      completedTasks: completed,
      percentage: pct,
    };
  }, [state.tasks, selectedListId]);

  const handleNoteChange = (value: string) => {
    setDraftNote(value);
    setSavingNote(true);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    const targetListId = selectedListId;
    saveTimerRef.current = setTimeout(async () => {
      await saveQuickNote(targetListId, value);
      setSavingNote(false);
    }, 450);
  };

  // Circular progress SVG geometry
  const size = 148;
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="w-full space-y-7">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[44px] sm:text-[52px] font-extrabold leading-[1.02] tracking-[-0.03em] text-[#14121d]">
            To-Do List
          </h1>
          <p className="text-[21px] font-normal text-[#656077] mt-1">
            Personal tasks and client task lists stay strictly separate.
          </p>
        </div>

        <select
          value={selectedListId}
          onChange={(e) => {
            const next = e.target.value;
            setSelectedListId(next);
            setOpenSections((prev) => ({ ...prev, [next]: true }));
          }}
          aria-label="Focus notes and progress list"
          className="h-12 min-w-[250px] rounded-[14px] border-2 border-[#DCF0B4] bg-white px-4 text-[19px] font-bold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
        >
          <option value="personal">Main Personal List</option>
          {state.clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </header>

      {/* Two-column layout: 70% left, 30% right on desktop; stacked on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-[7fr_3fr] gap-6 items-start">
        {/* Left Column (70%) — Separate Personal + Collapsible Client Sections */}
        <div className="min-w-0 space-y-4">
          {/* Compact Filters + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter tasks"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = filterMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterMode(opt.id)}
                    className={`h-9 px-3 rounded-full text-[15px] font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#7547F5] text-white"
                        : "bg-white border border-[#EAE7F2] text-[#4E4861] hover:border-[#DDD3FC] hover:text-[#14121d]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-[220px] shrink-0">
              <Search
                className="w-4 h-4 text-[#8C869E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2.2}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks or clients..."
                aria-label="Search tasks or client names"
                className="w-full h-9 rounded-full border border-[#EAE7F2] bg-white pl-9 pr-8 text-[15px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C869E] hover:text-[#14121d] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={2.4} />
                </button>
              )}
            </div>
          </div>

          {!isHydrated ? (
            <div className="h-64 rounded-[22px] border-2 border-[#DCF0B4] bg-white animate-pulse" />
          ) : (
            <>
              {/* Personal To-Do List (always kept strictly separate) */}
              {(() => {
                const personalTasks = state.tasks.filter(
                  (t) => t.listId === "personal"
                );
                const pendingCount = personalTasks.filter(
                  (t) => !t.completed
                ).length;
                const doneCount = personalTasks.filter(
                  (t) => t.completed
                ).length;
                const isOpen = Boolean(openSections.personal);

                return (
                  <section className="rounded-[22px] border-2 border-[#DCF0B4] bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleSection("personal")}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F9FDF1] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown
                            className="w-5 h-5 text-[#14121d] shrink-0"
                            strokeWidth={2.4}
                          />
                        ) : (
                          <ChevronRight
                            className="w-5 h-5 text-[#656077] shrink-0"
                            strokeWidth={2.4}
                          />
                        )}
                        <h2 className="text-[23px] font-extrabold text-[#14121d] truncate">
                          Main Personal List
                        </h2>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-full border border-[#FCEBB0] bg-[#FFFBE6] px-2.5 py-0.5 text-[13px] font-bold text-[#785700]">
                          {pendingCount} pending
                        </span>
                        <span className="rounded-full bg-[#B9E85B] px-2.5 py-0.5 text-[13px] font-bold text-[#14121d]">
                          {doneCount} done
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 border-t border-[#EDF6D8] pt-4 [&_div:first-child]:border-0 [&_div:first-child]:p-0">
                        <TaskListPanel
                          listId="personal"
                          placeholder="Add a personal task..."
                          emptyMessage="Your Main Personal List is empty."
                          borderColor="#DCF0B4"
                          accentColor="#B9E85B"
                          filter={filterMode}
                          searchQuery={searchQuery}
                        />
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Separate Collapsible Section for Every Client */}
              {state.clients.map((client) => {
                const clientTasks = state.tasks.filter(
                  (t) => t.listId === client.id
                );
                const clientNameMatches =
                  Boolean(normalizedSearch) &&
                  client.name.toLowerCase().includes(normalizedSearch);
                const matchingTasks = clientTasks.filter((t) => {
                  if (!matchesFilter(t)) return false;
                  if (normalizedSearch && !clientNameMatches) {
                    return t.text.toLowerCase().includes(normalizedSearch);
                  }
                  return true;
                });
                if (normalizedSearch && !clientNameMatches && matchingTasks.length === 0) {
                  return null;
                }

                const totalCount = clientTasks.length;
                const pendingCount = clientTasks.filter(
                  (t) => !t.completed
                ).length;
                const doneCount = clientTasks.filter((t) => t.completed).length;
                const overdueCount = clientTasks.filter(
                  (t) =>
                    !t.completed &&
                    Boolean(t.dueDate) &&
                    t.dueDate! < todayIso
                ).length;
                const clientPct =
                  totalCount === 0
                    ? 0
                    : Math.round((doneCount / totalCount) * 100);
                const hasOverdue = overdueCount > 0;
                const isOpen =
                  Boolean(openSections[client.id]) ||
                  (Boolean(normalizedSearch) &&
                    (clientNameMatches || matchingTasks.length > 0));

                return (
                  <section
                    key={client.id}
                    className={`rounded-[22px] border-2 bg-white overflow-hidden transition-colors ${
                      hasOverdue ? "border-[#FFC7BA]" : "border-[#DDD3FC]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(client.id)}
                      aria-expanded={isOpen}
                      className={`w-full px-5 py-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        hasOverdue ? "hover:bg-[#FFF8F6]" : "hover:bg-[#F9F7FF]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isOpen ? (
                          <ChevronDown
                            className="w-5 h-5 text-[#14121d] shrink-0"
                            strokeWidth={2.4}
                          />
                        ) : (
                          <ChevronRight
                            className="w-5 h-5 text-[#656077] shrink-0"
                            strokeWidth={2.4}
                          />
                        )}
                        <h2 className="text-[23px] font-extrabold text-[#14121d] truncate">
                          {client.name}
                        </h2>
                        {hasOverdue && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-[#FF684A] px-2 py-0.5 text-[12px] font-bold text-white shrink-0"
                            title={`${overdueCount} overdue ${
                              overdueCount === 1 ? "task" : "tasks"
                            }`}
                          >
                            <AlertCircle className="w-3 h-3" strokeWidth={2.4} />
                            {overdueCount} overdue
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {/* Small progress indicator: completed/total + thin bar */}
                        <div className="hidden sm:flex items-center gap-2">
                          <span className="text-[13px] font-bold text-[#4E4861] tabular-nums">
                            {doneCount}/{totalCount}
                          </span>
                          <div
                            className="w-16 h-1.5 rounded-full bg-[#EFEAFA] overflow-hidden"
                            role="progressbar"
                            aria-valuenow={clientPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${client.name} progress: ${doneCount} of ${totalCount} tasks completed`}
                          >
                            <div
                              className="h-full rounded-full transition-[width] duration-300 ease-out"
                              style={{
                                width: `${clientPct}%`,
                                backgroundColor: hasOverdue
                                  ? "#FF684A"
                                  : "#7547F5",
                              }}
                            />
                          </div>
                        </div>

                        <span className="sm:hidden text-[13px] font-bold text-[#4E4861] tabular-nums">
                          {doneCount}/{totalCount}
                        </span>

                        <span className="rounded-full border border-[#FCEBB0] bg-[#FFFBE6] px-2.5 py-0.5 text-[13px] font-bold text-[#785700]">
                          {pendingCount} pending
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5 border-t border-[#EFEAFA] pt-4 [&_div:first-child]:border-0 [&_div:first-child]:p-0">
                        <TaskListPanel
                          listId={client.id}
                          placeholder={`Add a task for ${client.name}...`}
                          emptyMessage={`No tasks for ${client.name} yet.`}
                          borderColor="#DDD3FC"
                          accentColor="#7547F5"
                          filter={filterMode}
                          searchQuery={clientNameMatches ? "" : searchQuery}
                        />
                      </div>
                    )}
                  </section>
                );
              })}

              {state.clients.length === 0 && (
                <div className="rounded-[22px] border-2 border-dashed border-[#EAE7F2] bg-white px-6 py-8 text-center">
                  <p className="text-[18px] font-medium text-[#656077]">
                    No clients added yet. New clients automatically appear here with their own task section.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Column (30%) — Task Progress, Quick Notes & Motivational Card */}
        <div className="flex flex-col gap-6 min-w-0">
          {/* 1. Task Progress */}
          <section className="rounded-[22px] border-2 border-[#DDD3FC] bg-white p-6 flex flex-col items-center text-center">
            <h2 className="text-[24px] font-bold text-[#14121d] self-start">
              Task Progress
            </h2>

            <div className="relative mt-4 mb-3 flex items-center justify-center">
              <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="-rotate-90"
                aria-label={`Task completion progress: ${percentage}%`}
              >
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#EFEAFA"
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#7547F5"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[36px] font-extrabold leading-none tracking-[-0.03em] text-[#14121d]">
                  {isHydrated ? `${percentage}%` : "0%"}
                </span>
              </div>
            </div>

            <p className="text-[19px] font-medium text-[#656077]">
              {isHydrated
                ? `${completedTasks}/${totalTasks} ${
                    totalTasks === 1 ? "task" : "tasks"
                  } completed`
                : "0/0 tasks completed"}
            </p>
          </section>

          {/* 2. Quick Notes */}
          <section className="rounded-[22px] border-2 border-[#FCEBB0] bg-white p-6 flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[24px] font-bold text-[#14121d]">
                Quick Notes
              </h2>
              <span className="text-[14px] font-medium text-[#8C869E]">
                {savingNote ? "Saving..." : "Auto-saved"}
              </span>
            </div>
            <textarea
              value={isHydrated ? draftNote : ""}
              onChange={(e) => handleNoteChange(e.target.value)}
              rows={6}
              placeholder={
                activeClient
                  ? `Jot down notes for ${activeClient.name}...`
                  : "Jot down personal notes..."
              }
              aria-label={`Quick notes for ${
                activeClient ? activeClient.name : "Main Personal List"
              }`}
              className="w-full rounded-[14px] border border-[#EAE7F2] bg-white px-4 py-3 text-[19px] font-medium leading-snug text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none resize-y"
            />
          </section>

          {/* 3. Motivational Card */}
          <section className="rounded-[22px] bg-[#FF85B3] px-7 py-8 flex flex-col justify-between min-h-[168px]">
            <svg
              width="30"
              height="30"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="mb-4"
            >
              <circle cx="32" cy="14" r="10.5" fill="#14121d" />
              <circle cx="49.1" cy="26.4" r="10.5" fill="#14121d" />
              <circle cx="42.6" cy="46.6" r="10.5" fill="#14121d" />
              <circle cx="21.4" cy="46.6" r="10.5" fill="#14121d" />
              <circle cx="14.9" cy="26.4" r="10.5" fill="#14121d" />
              <circle cx="32" cy="32" r="8" fill="#FF85B3" />
            </svg>
            <p className="text-[34px] sm:text-[36px] font-extrabold leading-[0.98] tracking-[-0.03em] text-[#14121d]">
              Small steps.
              <br />
              Big blooms.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
