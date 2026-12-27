"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Loader2,
  Pencil,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AGENT_TOOL_LABELS,
  type AgentActionProposal,
} from "@/lib/ai/agentTools";

interface AiActionPlanCardProps {
  explanation: string;
  targetWorkspace: string;
  actions: AgentActionProposal[];
  conversationId: string | null;
  onActionsUpdated: (next: AgentActionProposal[]) => void;
  onWorkspaceMutated?: () => void;
}

export function AiActionPlanCard({
  explanation,
  targetWorkspace,
  actions,
  conversationId,
  onActionsUpdated,
  onWorkspaceMutated,
}: AiActionPlanCardProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>("");
  const [editError, setEditError] = useState<string | null>(null);

  const pendingCount = actions.filter((a) => a.status === "pending").length;

  const executeSingle = async (action: AgentActionProposal): Promise<AgentActionProposal> => {
    const res = await fetch("/api/ai/agent/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: action.idempotencyKey,
        toolName: action.toolName,
        payload: action.payload,
        clientId: action.clientId,
        conversationId,
        approved: true,
        confirmDestructive: action.isDestructive,
      }),
    });

    const data = (await res.json()) as {
      status?: string;
      resultSummary?: string;
      actionRecordId?: string;
      canUndo?: boolean;
      error?: string;
    };

    if (!res.ok) {
      return {
        ...action,
        status: "failed",
        resultSummary: data.error || "Action failed.",
      };
    }

    return {
      ...action,
      status: "executed",
      resultSummary: data.resultSummary || "Executed successfully.",
      actionRecordId: data.actionRecordId,
      canUndo: Boolean(data.canUndo && data.actionRecordId),
    };
  };

  const handleApproveOne = async (target: AgentActionProposal) => {
    if (busyKey || busyAll || target.status !== "pending") return;
    setBusyKey(target.idempotencyKey);
    try {
      const updated = await executeSingle(target);
      onActionsUpdated(
        actions.map((a) =>
          a.idempotencyKey === target.idempotencyKey ? updated : a
        )
      );
      if (updated.status === "executed") {
        onWorkspaceMutated?.();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleApproveAll = async () => {
    if (busyAll || busyKey || pendingCount === 0) return;
    setBusyAll(true);
    const current = [...actions];
    let anySuccess = false;

    try {
      for (let i = 0; i < current.length; i++) {
        if (current[i].status !== "pending") continue;
        const result = await executeSingle(current[i]);
        current[i] = result;
        if (result.status === "executed") anySuccess = true;
        onActionsUpdated([...current]);
      }
      if (anySuccess) {
        onWorkspaceMutated?.();
      }
    } finally {
      setBusyAll(false);
    }
  };

  const handleRejectOne = (key: string) => {
    onActionsUpdated(
      actions.map((a) =>
        a.idempotencyKey === key
          ? { ...a, status: "rejected", resultSummary: "Rejected by user." }
          : a
      )
    );
  };

  const handleUndoOne = async (target: AgentActionProposal) => {
    if (!target.actionRecordId || busyKey || busyAll) return;
    setBusyKey(target.idempotencyKey);
    try {
      const res = await fetch("/api/ai/agent/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actionRecordId: target.actionRecordId }),
      });
      if (res.ok) {
        onActionsUpdated(
          actions.map((a) =>
            a.idempotencyKey === target.idempotencyKey
              ? {
                  ...a,
                  status: "undone",
                  canUndo: false,
                  resultSummary: "Undone.",
                }
              : a
          )
        );
        onWorkspaceMutated?.();
      }
    } finally {
      setBusyKey(null);
    }
  };

  const openEdit = (action: AgentActionProposal) => {
    setEditError(null);
    setEditingKey(action.idempotencyKey);
    setEditDraft(JSON.stringify(action.payload, null, 2));
  };

  const saveEdit = (key: string) => {
    try {
      const parsed = JSON.parse(editDraft) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setEditError("Payload must be a JSON object.");
        return;
      }
      onActionsUpdated(
        actions.map((a) =>
          a.idempotencyKey === key ? { ...a, payload: parsed } : a
        )
      );
      setEditingKey(null);
      setEditError(null);
    } catch {
      setEditError("Invalid JSON syntax.");
    }
  };

  return (
    <div className="rounded-[20px] border-2 border-[#DDD3FC] bg-[#FAF9FE] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#7547F5] text-white px-2.5 py-0.5 text-[12px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Approval Required
            </span>
            <span className="rounded-full border border-[#DDD3FC] bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#5B32D4]">
              Workspace: {targetWorkspace}
            </span>
          </div>
          <p className="text-[16px] font-medium text-[#14121d] leading-snug">
            {explanation}
          </p>
        </div>

        {pendingCount > 1 && (
          <button
            type="button"
            onClick={() => void handleApproveAll()}
            disabled={busyAll || Boolean(busyKey)}
            className="h-9 px-3.5 rounded-[11px] bg-[#7547F5] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {busyAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCheck className="w-4 h-4" />
            )}
            Approve All ({pendingCount})
          </button>
        )}
      </div>

      {actions.length === 0 ? (
        <p className="text-[15px] text-[#656077]">
          No executable workspace actions were proposed for this request.
        </p>
      ) : (
        <div className="space-y-2.5">
          {actions.map((action) => {
            const isBusy = busyKey === action.idempotencyKey;
            const isEditing = editingKey === action.idempotencyKey;

            const statusBadge = {
              pending: "bg-[#FFFBE6] border-[#FCEBB0] text-[#785700]",
              approved: "bg-[#F4F0FE] border-[#DDD3FC] text-[#5B32D4]",
              executed: "bg-[#F5FCE6] border-[#DCF0B4] text-[#416607]",
              failed: "bg-[#FFF2EF] border-[#FFD1C7] text-[#9F2912]",
              rejected: "bg-[#F4F2F8] border-[#EAE7F2] text-[#656077]",
              undone: "bg-[#F4F2F8] border-[#EAE7F2] text-[#656077]",
            }[action.status];

            return (
              <div
                key={action.idempotencyKey}
                className="rounded-[15px] border border-[#EAE7F2] bg-white p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-bold text-[#7547F5]">
                        {AGENT_TOOL_LABELS[action.toolName]}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${statusBadge}`}
                      >
                        {action.status}
                      </span>
                    </div>
                    <p className="text-[16px] font-bold text-[#14121d] mt-0.5">
                      {action.summary}
                    </p>
                  </div>

                  {action.status === "pending" && !isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(action)}
                        disabled={isBusy || busyAll}
                        className="h-8 px-2.5 rounded-[9px] border border-[#EAE7F2] bg-white text-[13px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectOne(action.idempotencyKey)}
                        disabled={isBusy || busyAll}
                        className="h-8 px-2.5 rounded-[9px] border border-[#FFD1C7] bg-white text-[13px] font-bold text-[#FF684A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleApproveOne(action)}
                        disabled={isBusy || busyAll}
                        className="h-8 px-3 rounded-[9px] bg-[#7547F5] text-white text-[13px] font-bold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Approve
                      </button>
                    </div>
                  )}

                  {action.status === "executed" && action.canUndo && (
                    <button
                      type="button"
                      onClick={() => void handleUndoOne(action)}
                      disabled={isBusy || busyAll}
                      className="h-8 px-2.5 rounded-[9px] border border-[#EAE7F2] bg-white text-[13px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  )}
                </div>

                {action.conflictWarning && (
                  <div className="flex items-start gap-2 rounded-[10px] border border-[#FCEBB0] bg-[#FFFBE6] px-3 py-2 text-[13px] font-semibold text-[#785700]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{action.conflictWarning}</span>
                  </div>
                )}

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      rows={6}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-[10px] border border-[#DDD3FC] bg-[#FAF9FE] p-2.5 font-mono text-[13px] text-[#14121d] focus:outline-none"
                    />
                    {editError && (
                      <p className="text-[13px] font-bold text-[#FF684A]">
                        {editError}
                      </p>
                    )}
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingKey(null)}
                        className="h-8 px-3 rounded-[9px] border border-[#EAE7F2] text-[13px] font-bold text-[#656077] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(action.idempotencyKey)}
                        className="h-8 px-3 rounded-[9px] bg-[#7547F5] text-white text-[13px] font-bold cursor-pointer"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[10px] bg-[#FAF9FE] border border-[#F4F2F8] px-3 py-2 text-[13px] text-[#4C475C] space-y-0.5">
                    {Object.entries(action.payload).map(([k, v]) => (
                      <div key={k} className="break-words">
                        <span className="font-bold text-[#14121d]">{k}:</span>{" "}
                        <span>{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {action.resultSummary && (
                  <p className="text-[13px] font-semibold text-[#656077]">
                    {action.resultSummary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
