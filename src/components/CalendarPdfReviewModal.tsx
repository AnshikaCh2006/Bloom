"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Trash2 } from "lucide-react";
import { ContentType } from "@/types/bloom";
import { CONTENT_TYPE_STYLES, CONTENT_TYPES } from "@/lib/constants";
import { Modal } from "./Modal";

export interface ReviewCalendarItem {
  tempId: string;
  selected: boolean;
  scheduled_date: string; // "" when missing/ambiguous
  date_note: string | null;
  content_type: ContentType;
  content_idea: string;
  content_description: string;
  isDuplicate: boolean;
}

interface CalendarPdfReviewModalProps {
  open: boolean;
  onClose: () => void;
  clientName: string;
  pdfFileName: string;
  initialItems: ReviewCalendarItem[];
  saving: boolean;
  onConfirmSave: (items: ReviewCalendarItem[]) => Promise<void>;
}

export function CalendarPdfReviewModal({
  open,
  onClose,
  clientName,
  pdfFileName,
  initialItems,
  saving,
  onConfirmSave,
}: CalendarPdfReviewModalProps) {
  const [items, setItems] = useState<ReviewCalendarItem[]>(initialItems);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setItems(initialItems);
    setValidationError(null);
  }, [initialItems, open]);

  const updateItem = (
    tempId: string,
    updates: Partial<ReviewCalendarItem>
  ) => {
    setValidationError(null);
    setItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, ...updates } : item
      )
    );
  };

  const removeItem = (tempId: string) => {
    setItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const selectedItems = items.filter((i) => i.selected);
  const missingDateCount = selectedItems.filter(
    (i) => !i.scheduled_date || !/^\d{4}-\d{2}-\d{2}$/.test(i.scheduled_date)
  ).length;

  const handleConfirm = async () => {
    setValidationError(null);
    if (selectedItems.length === 0) {
      setValidationError("Select at least one entry to import, or close to cancel.");
      return;
    }

    const missingIdeas = selectedItems.some((i) => !i.content_idea.trim());
    if (missingIdeas) {
      setValidationError("Every selected entry must have a Content Idea.");
      return;
    }

    if (missingDateCount > 0) {
      setValidationError(
        `Please set a valid date for ${missingDateCount} selected ${
          missingDateCount === 1 ? "entry" : "entries"
        } before saving, or uncheck them.`
      );
      return;
    }

    await onConfirmSave(selectedItems);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Review Extracted Content"
      subtitle={`${clientName} · ${pdfFileName}`}
      fullScreenOnMobile
      maxWidthClass="max-w-[780px]"
      borderColor="#FCEBB0"
    >
      <div className="space-y-5">
        {items.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-[20px] font-bold text-[#14121d]">
              No content entries found in this PDF.
            </p>
            <p className="text-[17px] text-[#656077]">
              The original PDF has still been saved to {clientName}&apos;s File Library.
            </p>
          </div>
        ) : (
          <>
            <p className="text-[17px] font-normal text-[#656077]">
              Review, edit, or remove entries before adding them to{" "}
              <strong className="text-[#14121d]">{clientName}</strong>&apos;s calendar.
              Entries with missing dates are flagged so nothing is guessed.
            </p>

            {validationError && (
              <div className="rounded-[14px] border-2 border-[#FFD1C7] bg-[#FFF2EF] px-4 py-3 text-[16px] font-semibold text-[#9F2912]">
                {validationError}
              </div>
            )}

            <div className="space-y-4">
              {items.map((item) => {
                const style = CONTENT_TYPE_STYLES[item.content_type];
                const needsDate =
                  !item.scheduled_date ||
                  !/^\d{4}-\d{2}-\d{2}$/.test(item.scheduled_date);

                return (
                  <div
                    key={item.tempId}
                    className={`rounded-[18px] border-2 bg-white p-4 space-y-3 transition-opacity ${
                      item.selected ? "opacity-100" : "opacity-55"
                    }`}
                    style={{
                      borderColor: needsDate
                        ? "#FF684A"
                        : item.selected
                          ? style.bg
                          : "#EAE7F2",
                    }}
                  >
                    {/* Header row: checkbox, flags, delete */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) =>
                            updateItem(item.tempId, {
                              selected: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#7547F5] cursor-pointer"
                        />
                        <span
                          className="rounded-full px-3 py-0.5 text-[14px] font-bold"
                          style={{
                            backgroundColor: style.bg,
                            color: style.text,
                          }}
                        >
                          {item.content_type}
                        </span>
                      </label>

                      <div className="flex items-center gap-2 flex-wrap">
                        {needsDate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF2EF] border border-[#FFD1C7] px-2.5 py-0.5 text-[13px] font-bold text-[#9F2912]">
                            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2.2} />
                            {item.date_note || "Date needs review"}
                          </span>
                        )}
                        {item.isDuplicate && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFBE6] border border-[#FCEBB0] px-2.5 py-0.5 text-[13px] font-bold text-[#5C4B00]">
                            <Copy className="w-3.5 h-3.5" strokeWidth={2.2} />
                            Possible duplicate
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.tempId)}
                          aria-label="Remove entry"
                          title="Remove entry"
                          className="p-1.5 rounded-[10px] text-[#656077] hover:text-[#FF684A] hover:bg-[#FFF2EF] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={2} />
                        </button>
                      </div>
                    </div>

                    {/* Editable fields: Scheduled Date, Content Type, Content Idea, Content Description */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[15px] font-bold text-[#14121d] mb-1">
                          Scheduled Date
                        </label>
                        <input
                          type="date"
                          value={item.scheduled_date}
                          onChange={(e) =>
                            updateItem(item.tempId, {
                              scheduled_date: e.target.value,
                              date_note: e.target.value ? null : item.date_note,
                            })
                          }
                          className="w-full h-10 rounded-[12px] border border-[#EAE7F2] px-3 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[15px] font-bold text-[#14121d] mb-1">
                          Content Type
                        </label>
                        <select
                          value={item.content_type}
                          onChange={(e) =>
                            updateItem(item.tempId, {
                              content_type: e.target.value as ContentType,
                            })
                          }
                          className="w-full h-10 rounded-[12px] border border-[#EAE7F2] bg-white px-3 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
                        >
                          {CONTENT_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {type}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-[#14121d] mb-1">
                        Content Idea
                      </label>
                      <input
                        type="text"
                        value={item.content_idea}
                        onChange={(e) =>
                          updateItem(item.tempId, {
                            content_idea: e.target.value,
                          })
                        }
                        className="w-full h-10 rounded-[12px] border border-[#EAE7F2] px-3 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[15px] font-bold text-[#14121d] mb-1">
                        Content Description
                      </label>
                      <textarea
                        rows={2}
                        value={item.content_description}
                        onChange={(e) =>
                          updateItem(item.tempId, {
                            content_description: e.target.value,
                          })
                        }
                        className="w-full rounded-[12px] border border-[#EAE7F2] px-3 py-2 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none resize-y"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE7F2]">
              <span className="text-[16px] font-semibold text-[#656077]">
                {selectedItems.length} of {items.length} selected
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={saving || selectedItems.length === 0}
                  className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4" strokeWidth={2.5} />
                  {saving
                    ? "Saving..."
                    : `Save ${selectedItems.length} ${
                        selectedItems.length === 1 ? "Entry" : "Entries"
                      }`}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
