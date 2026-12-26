"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBloom } from "@/context/BloomContext";
import { TaskListPanel } from "@/components/TaskListPanel";

export default function TodosPage() {
  const { state, isHydrated, saveQuickNote } = useBloom();
  const [selectedListId, setSelectedListId] = useState<string>("personal");
  const [draftNote, setDraftNote] = useState<string>("");
  const [savingNote, setSavingNote] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
          onChange={(e) => setSelectedListId(e.target.value)}
          aria-label="Select task list"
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
        {/* Left Column (70%) — Task Input, Add Button & Task List */}
        <div className="min-w-0">
          {!isHydrated ? (
            <div className="h-64 rounded-[22px] border-2 border-[#DCF0B4] bg-white" />
          ) : (
            <div className="[&_input]:text-[19px] [&_button]:text-[18px] [&_li_span]:text-[20px]">
              <TaskListPanel
                listId={selectedListId}
                placeholder={
                  activeClient
                    ? `Add a task for ${activeClient.name}...`
                    : "Add a personal task..."
                }
                emptyMessage={
                  activeClient
                    ? `No tasks for ${activeClient.name} yet.`
                    : "Your Main Personal List is empty."
                }
                borderColor={activeClient ? "#DDD3FC" : "#DCF0B4"}
                accentColor={activeClient ? "#7547F5" : "#B9E85B"}
              />
            </div>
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
