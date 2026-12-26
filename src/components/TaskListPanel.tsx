"use client";

import React, { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useBloom } from "@/context/BloomContext";

interface TaskListPanelProps {
  listId: "personal" | string;
  emptyMessage?: string;
  placeholder?: string;
  borderColor?: string;
  accentColor?: string;
  compact?: boolean;
}

export function TaskListPanel({
  listId,
  emptyMessage = "No tasks yet. Add your first task above.",
  placeholder = "Add a new task...",
  borderColor = "#DCF0B4",
  accentColor = "#B9E85B",
  compact = false,
}: TaskListPanelProps) {
  const { state, addTask, updateTask, toggleTask, deleteTask } = useBloom();
  const [newTaskText, setNewTaskText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const listTasks = state.tasks.filter((t) => t.listId === listId);
  const pendingTasks = listTasks.filter((t) => !t.completed);
  const completedTasks = listTasks.filter((t) => t.completed);
  const orderedTasks = [...pendingTasks, ...completedTasks];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    addTask(listId, trimmed);
    setNewTaskText("");
  };

  const startEdit = (id: string, currentText: string) => {
    setEditingId(id);
    setEditingText(currentText);
  };

  const saveEdit = (id: string) => {
    const trimmed = editingText.trim();
    if (trimmed) {
      updateTask(id, trimmed);
    }
    setEditingId(null);
    setEditingText("");
  };

  const isLightAccent =
    accentColor === "#B9E85B" ||
    accentColor === "#FFD84D" ||
    accentColor === "#FF85B3";

  return (
    <div
      className="bg-white rounded-[22px] border-2 p-5 sm:p-6"
      style={{ borderColor }}
    >
      <form onSubmit={handleAdd} className="flex gap-2.5 mb-5">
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
      </form>

      {orderedTasks.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-[19px] font-normal text-[#656077]">{emptyMessage}</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {orderedTasks.map((task) => {
            const isEditing = editingId === task.id;
            return (
              <li
                key={task.id}
                className="flex items-center gap-3 rounded-[14px] border border-[#EAE7F2] bg-white px-3.5 py-2.5 transition-colors hover:border-[#DDD3FC]"
              >
                <button
                  type="button"
                  onClick={() => toggleTask(task.id)}
                  aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
                  className="w-6 h-6 rounded-[8px] border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  style={{
                    borderColor: task.completed ? accentColor : "#CFC9E0",
                    backgroundColor: task.completed ? accentColor : "#FFFFFF",
                    color: isLightAccent ? "#14121d" : "#FFFFFF",
                  }}
                >
                  {task.completed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                </button>

                {isEditing ? (
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEdit(task.id);
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setEditingText("");
                        }
                      }}
                      autoFocus
                      className="flex-1 min-w-0 h-9 rounded-[10px] border border-[#7547F5] px-3 text-[17px] font-medium text-[#14121d] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(task.id)}
                      aria-label="Save task"
                      className="p-1.5 rounded-[10px] bg-[#7547F5] text-white cursor-pointer"
                    >
                      <Check className="w-4 h-4" strokeWidth={2.4} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditingText("");
                      }}
                      aria-label="Cancel edit"
                      className="p-1.5 rounded-[10px] border border-[#EAE7F2] text-[#656077] cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={2.2} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span
                      className={`flex-1 min-w-0 text-[20px] leading-snug break-words ${
                        task.completed
                          ? "line-through text-[#9892AC] font-normal"
                          : "text-[#14121d] font-medium"
                      }`}
                    >
                      {task.text}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(task.id, task.text)}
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
          })}
        </ul>
      )}
    </div>
  );
}
