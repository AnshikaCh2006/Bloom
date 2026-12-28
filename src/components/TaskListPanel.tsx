"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import type { TaskPriority, TodoTask } from "@/types/bloom";

export type TaskFilterMode =
  | "all"
  | "today"
  | "upcoming"
  | "overdue"
  | "completed";

interface TaskListPanelProps {
  listId: "personal" | string;
  emptyMessage?: string;
  placeholder?: string;
  borderColor?: string;
  accentColor?: string;
  compact?: boolean;
  filter?: TaskFilterMode;
  searchQuery?: string;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; bg: string; border: string; text: string }
> = {
  high: {
    label: "High",
    bg: "#FFF2EF",
    border: "#FFC7BA",
    text: "#C43B1F",
  },
  medium: {
    label: "Medium",
    bg: "#FFFBE6",
    border: "#FCEBB0",
    text: "#785700",
  },
  low: {
    label: "Low",
    bg: "#F3FBE3",
    border: "#DCF0B4",
    text: "#3F5E0E",
  },
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isTaskOverdue(task: TodoTask, todayIso: string): boolean {
  return !task.completed && Boolean(task.dueDate) && task.dueDate! < todayIso;
}

function formatDueDate(dateStr: string, todayIso: string): string {
  if (dateStr === todayIso) return "Today";

  const [ty, tm, td] = todayIso.split("-").map(Number);
  const today = new Date(ty, tm - 1, td);
  const [y, m, d] = dateStr.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";

  return target.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(y !== ty ? { year: "numeric" } : {}),
  });
}

function compareIncompleteTasks(a: TodoTask, b: TodoTask): number {
  const aHasDate = Boolean(a.dueDate);
  const bHasDate = Boolean(b.dueDate);

  if (aHasDate && !bHasDate) return -1;
  if (!aHasDate && bHasDate) return 1;
  if (aHasDate && bHasDate && a.dueDate !== b.dueDate) {
    return a.dueDate!.localeCompare(b.dueDate!);
  }

  const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (pDiff !== 0) return pDiff;

  return b.createdAt.localeCompare(a.createdAt);
}

export function TaskListPanel({
  listId,
  emptyMessage = "No tasks yet. Add your first task above.",
  placeholder = "Add a new task...",
  borderColor = "#DCF0B4",
  accentColor = "#B9E85B",
  compact = false,
  filter = "all",
  searchQuery = "",
}: TaskListPanelProps) {
  const { state, addTask, updateTask, toggleTask, deleteTask } = useBloom();
  const [newTaskText, setNewTaskText] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingDueDate, setEditingDueDate] = useState("");
  const [editingPriority, setEditingPriority] = useState<TaskPriority>("medium");

  const [showCompleted, setShowCompleted] = useState(false);

  const todayIso = getTodayIso();

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const { pendingTasks, completedTasks } = useMemo(() => {
    const listTasks = state.tasks.filter((t) => {
      if (t.listId !== listId) return false;
      if (normalizedQuery && !t.text.toLowerCase().includes(normalizedQuery)) {
        return false;
      }
      switch (filter) {
        case "today":
          return !t.completed && t.dueDate === todayIso;
        case "upcoming":
          return !t.completed && Boolean(t.dueDate) && t.dueDate! > todayIso;
        case "overdue":
          return !t.completed && Boolean(t.dueDate) && t.dueDate! < todayIso;
        case "completed":
          return t.completed;
        default:
          return true;
      }
    });
    const pending = listTasks
      .filter((t) => !t.completed)
      .sort(compareIncompleteTasks);
    const completed = listTasks.filter((t) => t.completed);
    return { pendingTasks: pending, completedTasks: completed };
  }, [state.tasks, listId, filter, normalizedQuery, todayIso]);

  const isCompletedFilter = filter === "completed";
  const isFiltered = filter !== "all" || Boolean(normalizedQuery);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    addTask(listId, trimmed, {
      dueDate: newDueDate || null,
      priority: newPriority,
    });
    setNewTaskText("");
    setNewDueDate("");
    setNewPriority("medium");
  };

  const startEdit = (task: TodoTask) => {
    setEditingId(task.id);
    setEditingText(task.text);
    setEditingDueDate(task.dueDate ?? "");
    setEditingPriority(task.priority);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingText("");
    setEditingDueDate("");
    setEditingPriority("medium");
  };

  const saveEdit = (id: string) => {
    const trimmed = editingText.trim();
    if (trimmed) {
      updateTask(id, trimmed, {
        dueDate: editingDueDate || null,
        priority: editingPriority,
      });
    }
    cancelEdit();
  };

  const isLightAccent =
    accentColor === "#B9E85B" ||
    accentColor === "#FFD84D" ||
    accentColor === "#FF85B3";

  const renderTaskRow = (task: TodoTask) => {
    const isEditing = editingId === task.id;
    const overdue = isTaskOverdue(task, todayIso);
    const priorityStyle = PRIORITY_META[task.priority] ?? PRIORITY_META.medium;

    return (
      <li
        key={task.id}
        className={`flex items-start gap-3 rounded-[14px] border px-3.5 py-2.5 transition-colors ${
          overdue
            ? "border-[#FFC7BA] bg-[#FFF8F6]"
            : "border-[#EAE7F2] bg-white hover:border-[#DDD3FC]"
        }`}
      >
        <button
          type="button"
          onClick={() => toggleTask(task.id)}
          aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
          className="mt-0.5 w-6 h-6 rounded-[8px] border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          style={{
            borderColor: task.completed
              ? accentColor
              : overdue
              ? "#FF684A"
              : "#CFC9E0",
            backgroundColor: task.completed ? accentColor : "#FFFFFF",
            color: isLightAccent ? "#14121d" : "#FFFFFF",
          }}
        >
          {task.completed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
        </button>

        {isEditing ? (
          <div className="flex-1 min-w-0 space-y-2">
            <input
              type="text"
              value={editingText}
              onChange={(e) => setEditingText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveEdit(task.id);
                if (e.key === "Escape") cancelEdit();
              }}
              autoFocus
              className="w-full h-9 rounded-[10px] border border-[#7547F5] px-3 text-[17px] font-medium text-[#14121d] focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Calendar
                  className="w-3.5 h-3.5 text-[#656077]"
                  strokeWidth={2.2}
                />
                <input
                  type="date"
                  value={editingDueDate}
                  onChange={(e) => setEditingDueDate(e.target.value)}
                  aria-label="Edit due date"
                  className="h-8 rounded-[9px] border border-[#EAE7F2] bg-white px-2 text-[14px] font-semibold text-[#14121d] focus:border-[#7547F5] focus:outline-none"
                />
                {editingDueDate && (
                  <button
                    type="button"
                    onClick={() => setEditingDueDate("")}
                    className="text-[12px] font-bold text-[#656077] hover:text-[#14121d] px-1 cursor-pointer"
                    title="Clear due date"
                  >
                    Clear
                  </button>
                )}
              </div>

              <select
                value={editingPriority}
                onChange={(e) =>
                  setEditingPriority(e.target.value as TaskPriority)
                }
                aria-label="Edit priority"
                className="h-8 rounded-[9px] border border-[#EAE7F2] bg-white px-2 text-[14px] font-semibold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
              >
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>

              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => saveEdit(task.id)}
                  aria-label="Save task"
                  className="h-8 px-3 rounded-[9px] bg-[#7547F5] text-white text-[14px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  Save
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  aria-label="Cancel edit"
                  className="h-8 w-8 rounded-[9px] border border-[#EAE7F2] text-[#656077] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 min-w-0">
              <span
                className={`block text-[19px] leading-snug break-words ${
                  task.completed
                    ? "line-through text-[#9892AC] font-normal"
                    : "text-[#14121d] font-medium"
                }`}
              >
                {task.text}
              </span>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-bold leading-none"
                  style={{
                    backgroundColor: task.completed
                      ? "#F7F6FA"
                      : priorityStyle.bg,
                    borderColor: task.completed
                      ? "#EAE7F2"
                      : priorityStyle.border,
                    color: task.completed ? "#9892AC" : priorityStyle.text,
                  }}
                >
                  <Flag className="w-3 h-3" strokeWidth={2.4} />
                  {priorityStyle.label}
                </span>

                {task.dueDate && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-bold leading-none ${
                      task.completed
                        ? "border-[#EAE7F2] bg-[#F7F6FA] text-[#9892AC]"
                        : overdue
                        ? "border-[#FF684A] bg-[#FF684A] text-white"
                        : "border-[#EAE7F2] bg-[#F9F8FC] text-[#4E4861]"
                    }`}
                  >
                    {overdue ? (
                      <AlertCircle className="w-3 h-3" strokeWidth={2.4} />
                    ) : (
                      <Calendar className="w-3 h-3" strokeWidth={2.2} />
                    )}
                    {overdue
                      ? `Overdue · ${formatDueDate(task.dueDate, todayIso)}`
                      : formatDueDate(task.dueDate, todayIso)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => startEdit(task)}
                aria-label="Edit task"
                className="p-1.5 rounded-[10px] text-[#656077] hover:text-[#7547F5] hover:bg-[#F4F0FE] transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => deleteTask(task.id)}
                aria-label="Delete task"
                className="p-1.5 rounded-[10px] text-[#656077] hover:text-[#FF684A] hover:bg-[#FFF2EF] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          </>
        )}
      </li>
    );
  };

  return (
    <div
      className="bg-white rounded-[22px] border-2 p-5 sm:p-6"
      style={{ borderColor }}
    >
      <form onSubmit={handleAdd} className="space-y-2.5 mb-5">
        <div className="flex gap-2.5">
          <input
            type="text"
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            placeholder={placeholder}
            className="flex-1 min-w-0 h-12 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[19px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none transition-colors"
          />
          <button
            type="submit"
            className="h-12 px-4 sm:px-5 rounded-[14px] text-[19px] font-bold inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
            style={{
              backgroundColor: accentColor,
              color: isLightAccent ? "#14121d" : "#FFFFFF",
            }}
          >
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
            <span className={compact ? "hidden sm:inline" : ""}>Add</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EAE7F2] bg-[#FCFBFF] px-2.5 h-9 text-[14px] font-semibold text-[#4E4861]">
            <Calendar className="w-3.5 h-3.5 text-[#656077]" strokeWidth={2.2} />
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              aria-label="Optional due date"
              className="bg-transparent text-[14px] font-semibold text-[#14121d] focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#EAE7F2] bg-[#FCFBFF] px-2.5 h-9 text-[14px] font-semibold text-[#4E4861]">
            <Flag className="w-3.5 h-3.5 text-[#656077]" strokeWidth={2.2} />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
              aria-label="Task priority"
              className="bg-transparent text-[14px] font-semibold text-[#14121d] focus:outline-none cursor-pointer pr-1"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
      </form>

      {pendingTasks.length === 0 && completedTasks.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-[19px] font-normal text-[#656077]">
            {isFiltered ? "No matching tasks." : emptyMessage}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingTasks.length > 0 && (
            <ul className="space-y-2.5">{pendingTasks.map(renderTaskRow)}</ul>
          )}

          {!isCompletedFilter &&
            pendingTasks.length === 0 &&
            completedTasks.length > 0 && (
              <p className="text-[16px] font-medium text-[#656077] py-1">
                All active tasks are complete.
              </p>
            )}

          {completedTasks.length > 0 &&
            (isCompletedFilter ? (
              <ul className="space-y-2.5">
                {completedTasks.map(renderTaskRow)}
              </ul>
            ) : (
              <div className="border-t border-[#F0EDF6] pt-3">
                <button
                  type="button"
                  onClick={() => setShowCompleted((prev) => !prev)}
                  aria-expanded={showCompleted}
                  className="flex items-center gap-1.5 text-[15px] font-bold text-[#656077] hover:text-[#14121d] transition-colors cursor-pointer"
                >
                  {showCompleted ? (
                    <ChevronDown className="w-4 h-4" strokeWidth={2.4} />
                  ) : (
                    <ChevronRight className="w-4 h-4" strokeWidth={2.4} />
                  )}
                  <span>Completed ({completedTasks.length})</span>
                </button>

                {showCompleted && (
                  <ul className="mt-2.5 space-y-2">
                    {completedTasks.map(renderTaskRow)}
                  </ul>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
