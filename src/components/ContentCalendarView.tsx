"use client";

import React, { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useBloom } from "@/context/BloomContext";
import { ContentEntry, ContentType } from "@/types/bloom";
import {
  CONTENT_TYPE_STYLES,
  CONTENT_TYPES,
  formatDateISO,
  formatReadableDate,
} from "@/lib/constants";
import { Modal } from "./Modal";
import type { ReviewCalendarItem } from "./CalendarPdfReviewModal";

const CalendarPdfReviewModal = dynamic(
  () =>
    import("./CalendarPdfReviewModal").then((mod) => ({
      default: mod.CalendarPdfReviewModal,
    })),
  { ssr: false }
);

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface ContentCalendarViewProps {
  /** If lockedClientId is passed (e.g. inside Client Workspace), hide client dropdown */
  lockedClientId?: string;
  /** Controlled client selection for /calendar page */
  selectedClientId?: string;
  onClientChange?: (clientId: string) => void;
}

export function ContentCalendarView({
  lockedClientId,
  selectedClientId,
  onClientChange,
}: ContentCalendarViewProps) {
  const {
    state,
    addContentEntry,
    updateContentEntry,
    toggleContentPosted,
    deleteContentEntry,
    uploadCalendarPdf,
    uploadFile,
    createFolder,
  } = useBloom();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-11
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "posted" | "pending">("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [postDetailsEntryId, setPostDetailsEntryId] = useState<string | null>(null);
  const [postUrlDraft, setPostUrlDraft] = useState("");
  const [postDateTimeDraft, setPostDateTimeDraft] = useState("");
  const [postDetailsError, setPostDetailsError] = useState<string | null>(null);
  const [pdfMessage, setPdfMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pdfProgress, setPdfProgress] = useState<{
    stage: string;
    percent: number;
  } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewPdfName, setReviewPdfName] = useState("");
  const [reviewItems, setReviewItems] = useState<ReviewCalendarItem[]>([]);
  const [savingReview, setSavingReview] = useState(false);

  // Add/Edit form state — strictly 3 fields: Content Type, Content Idea, Content Description
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [contentType, setContentType] = useState<ContentType>("Single Post");
  const [contentIdea, setContentIdea] = useState("");
  const [contentDescription, setContentDescription] = useState("");

  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveClientId =
    lockedClientId ??
    selectedClientId ??
    (state.clients.length > 0 ? state.clients[0].id : "");

  const activeClient = state.clients.find((c) => c.id === effectiveClientId);

  const monthLabel = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    [viewYear, viewMonth]
  );

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ dateIso: string | null; dayNumber: number | null }> = [];

    for (let i = 0; i < firstDayOfMonth; i++) {
      cells.push({ dateIso: null, dayNumber: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ dateIso: iso, dayNumber: day });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateIso: null, dayNumber: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, ContentEntry[]>();
    for (const entry of state.contentEntries) {
      if (entry.clientId !== effectiveClientId) continue;
      if (statusFilter === "posted" && !entry.isPosted) continue;
      if (statusFilter === "pending" && entry.isPosted) continue;
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return map;
  }, [state.contentEntries, effectiveClientId, statusFilter]);

  const toLocalDateTimeInput = (iso: string | null): string => {
    const dt = iso ? new Date(iso) : new Date();
    if (Number.isNaN(dt.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };

  const openPostDetails = (entry: ContentEntry) => {
    setPostDetailsError(null);
    setPostDetailsEntryId(entry.id);
    setPostUrlDraft(entry.postedUrl ?? "");
    setPostDateTimeDraft(toLocalDateTimeInput(entry.postedAt));
  };

  const closePostDetails = () => {
    setPostDetailsEntryId(null);
    setPostUrlDraft("");
    setPostDateTimeDraft("");
    setPostDetailsError(null);
  };

  const handleSavePostDetails = async (e: React.FormEvent, entry: ContentEntry) => {
    e.preventDefault();
    if (togglingId) return;
    setPostDetailsError(null);

    const trimmedUrl = postUrlDraft.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setPostDetailsError("Post URL must start with http:// or https://");
      return;
    }

    let isoPostedAt: string | null = new Date().toISOString();
    if (postDateTimeDraft) {
      const parsed = new Date(postDateTimeDraft);
      if (Number.isNaN(parsed.getTime())) {
        setPostDetailsError("Please enter a valid posting date and time.");
        return;
      }
      isoPostedAt = parsed.toISOString();
    }

    setTogglingId(entry.id);
    try {
      await toggleContentPosted(entry.id, true, {
        postedAt: isoPostedAt,
        postedUrl: trimmedUrl || null,
      });
      closePostDetails();
    } finally {
      setTogglingId(null);
    }
  };

  const handleUndoPosted = async (entry: ContentEntry) => {
    if (togglingId) return;
    setTogglingId(entry.id);
    try {
      await toggleContentPosted(entry.id, false);
      if (postDetailsEntryId === entry.id) {
        closePostDetails();
      }
    } finally {
      setTogglingId(null);
    }
  };

  const clientEntriesForMonth = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-`;
    return state.contentEntries.filter(
      (e) => e.clientId === effectiveClientId && e.date.startsWith(prefix)
    );
  }, [state.contentEntries, effectiveClientId, viewYear, viewMonth]);

  const activeDateEntries = activeDate ? entriesByDate.get(activeDate) ?? [] : [];
  const todayIso = formatDateISO(today);

  const monthStats = useMemo(() => {
    const total = clientEntriesForMonth.length;
    const published = clientEntriesForMonth.filter((e) => e.isPosted).length;
    const pending = total - published;
    const overdue = clientEntriesForMonth.filter(
      (e) => !e.isPosted && e.date < todayIso
    ).length;
    const completionPct = total > 0 ? Math.round((published / total) * 100) : 0;
    return { total, published, pending, overdue, completionPct };
  }, [clientEntriesForMonth, todayIso]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const resetForm = () => {
    setEditingEntryId(null);
    setContentType("Single Post");
    setContentIdea("");
    setContentDescription("");
  };

  const openDateModal = (dateIso: string) => {
    setActiveDate(dateIso);
    const existing = entriesByDate.get(dateIso) ?? [];
    resetForm();
    setShowForm(existing.length === 0);
  };

  const closeDateModal = () => {
    setActiveDate(null);
    setShowForm(false);
    resetForm();
  };

  const startEditEntry = (entry: ContentEntry) => {
    setEditingEntryId(entry.id);
    setContentType(entry.contentType);
    setContentIdea(entry.idea);
    setContentDescription(entry.description);
    setShowForm(true);
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDate || !effectiveClientId) return;
    const trimmedIdea = contentIdea.trim();
    if (!trimmedIdea) return;

    if (editingEntryId) {
      await updateContentEntry(editingEntryId, {
        contentType,
        idea: trimmedIdea,
        description: contentDescription,
      });
    } else {
      await addContentEntry({
        clientId: effectiveClientId,
        date: activeDate,
        contentType,
        idea: trimmedIdea,
        description: contentDescription,
      });
    }

    resetForm();
    setShowForm(false);
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!effectiveClientId || !activeClient) {
      setPdfMessage({
        type: "error",
        text: "Please select a client before uploading a calendar PDF.",
      });
      return;
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setPdfMessage({
        type: "error",
        text: "Invalid file type. Please upload a PDF (.pdf) file.",
      });
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setPdfMessage({
        type: "error",
        text: "PDF file exceeds the 20 MB upload limit.",
      });
      return;
    }

    setPdfMessage(null);
    setPdfProgress({ stage: "Reading PDF text...", percent: 15 });

    try {
      // 1. Extract text locally using PDF.js where appropriate
      const { extractTextFromPdfFile } = await import("@/lib/pdf/extractPdfText");
      const extractedText = await extractTextFromPdfFile(file, (pct) => {
        setPdfProgress({
          stage: "Reading PDF text...",
          percent: 15 + Math.round(pct * 0.25),
        });
      });

      // 2. Call authenticated server-side Gemini endpoint
      setPdfProgress({
        stage: "Extracting calendar entries with Gemini AI...",
        percent: 55,
      });

      const formData = new FormData();
      formData.append("clientId", effectiveClientId);
      formData.append("file", file);
      formData.append("extractedText", extractedText);

      const response = await fetch("/api/calendar/extract-pdf", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        entries?: Array<{
          scheduled_date: string | null;
          date_note: string | null;
          content_type: ContentType;
          content_idea: string;
          content_description: string;
          needs_date_review: boolean;
        }>;
        error?: string;
      };

      if (!response.ok) {
        setPdfProgress(null);
        setPdfMessage({
          type: "error",
          text: payload.error || "Could not extract entries from this PDF.",
        });
        return;
      }

      // 3. Automatically save original PDF to private calendar storage & client's File Library
      setPdfProgress({
        stage: `Saving PDF to ${activeClient.name}'s File Library...`,
        percent: 85,
      });

      await uploadCalendarPdf(effectiveClientId, file);

      let clientRootFolder = state.folders.find(
        (f) => f.clientId === effectiveClientId && f.isClientRoot
      );
      if (!clientRootFolder) {
        const created = await createFolder({
          name: activeClient.name,
          clientId: effectiveClientId,
          parentId: null,
          color: "purple",
        });
        if (created) clientRootFolder = created;
      }
      if (clientRootFolder) {
        await uploadFile({
          folderId: clientRootFolder.id,
          clientId: effectiveClientId,
          file,
        });
      }

      // 4. Flag potential duplicates against existing client entries
      const existingKeys = new Set(
        state.contentEntries
          .filter((entry) => entry.clientId === effectiveClientId)
          .map(
            (entry) =>
              `${entry.date}::${entry.idea.trim().toLowerCase()}`
          )
      );

      const extractedList = Array.isArray(payload.entries) ? payload.entries : [];
      const preparedItems: ReviewCalendarItem[] = extractedList.map(
        (entry, index) => {
          const dateVal = entry.scheduled_date ?? "";
          const ideaKey = `${dateVal}::${entry.content_idea.trim().toLowerCase()}`;
          const isDuplicate = Boolean(dateVal) && existingKeys.has(ideaKey);

          return {
            tempId: `pdf_item_${Date.now()}_${index}`,
            selected: !isDuplicate && !entry.needs_date_review,
            scheduled_date: dateVal,
            date_note: entry.date_note,
            content_type: entry.content_type,
            content_idea: entry.content_idea,
            content_description: entry.content_description,
            isDuplicate,
          };
        }
      );

      setPdfProgress(null);
      setReviewPdfName(file.name);
      setReviewItems(preparedItems);
      setReviewOpen(true);
    } catch {
      setPdfProgress(null);
      setPdfMessage({
        type: "error",
        text: "Unexpected error while uploading or analyzing the PDF. Please try again.",
      });
    }
  };

  const handleConfirmImport = async (itemsToSave: ReviewCalendarItem[]) => {
    if (!effectiveClientId) return;
    setSavingReview(true);
    let savedCount = 0;
    let skippedDupes = 0;

    try {
      const existingKeys = new Set(
        state.contentEntries
          .filter((entry) => entry.clientId === effectiveClientId)
          .map(
            (entry) =>
              `${entry.date}::${entry.idea.trim().toLowerCase()}`
          )
      );

      for (const item of itemsToSave) {
        const key = `${item.scheduled_date}::${item.content_idea.trim().toLowerCase()}`;
        if (existingKeys.has(key)) {
          skippedDupes += 1;
          continue;
        }
        const created = await addContentEntry({
          clientId: effectiveClientId,
          date: item.scheduled_date,
          contentType: item.content_type,
          idea: item.content_idea.trim(),
          description: item.content_description.trim(),
        });
        if (created) {
          existingKeys.add(key);
          savedCount += 1;
        }
      }

      setReviewOpen(false);

      // Automatically navigate to the month containing the earliest imported entry
      if (savedCount > 0) {
        const sortedDates = itemsToSave
          .map((item) => item.scheduled_date)
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
          .sort((a, b) => a.localeCompare(b));
        if (sortedDates.length > 0) {
          const [y, m] = sortedDates[0].split("-").map(Number);
          if (y && m) {
            setViewYear(y);
            setViewMonth(m - 1);
          }
        }
      }

      setPdfMessage({
        type: "success",
        text:
          skippedDupes > 0
            ? `Imported ${savedCount} ${savedCount === 1 ? "entry" : "entries"} (${skippedDupes} duplicate${skippedDupes === 1 ? "" : "s"} skipped) and saved PDF to File Library.`
            : `Imported ${savedCount} ${savedCount === 1 ? "entry" : "entries"} and saved PDF to File Library.`,
      });
    } finally {
      setSavingReview(false);
    }
  };

  const handleExportExcel = async () => {
    if (!activeClient) return;
    const { exportCalendarToExcel } = await import("@/lib/exportExcel");
    exportCalendarToExcel(clientEntriesForMonth, activeClient.name, monthLabel);
  };

  if (state.clients.length === 0) {
    return (
      <div className="bg-white rounded-[22px] border-2 border-[#FFD4E5] p-10 text-center">
        <h3 className="text-[26px] font-bold text-[#14121d]">
          No clients added yet
        </h3>
        <p className="text-[18px] font-normal text-[#656077] mt-1.5 max-w-md mx-auto">
          Add your first client to start planning their monthly content calendar.
        </p>
        <Link
          href="/clients"
          className="inline-flex items-center gap-2 mt-5 h-11 px-5 rounded-[14px] bg-[#FF85B3] text-[#14121d] text-[18px] font-bold hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          Go to My Clients
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {!lockedClientId && (
            <select
              value={effectiveClientId}
              onChange={(e) => onClientChange?.(e.target.value)}
              aria-label="Select client"
              className="h-12 min-w-[220px] rounded-[14px] border-2 border-[#DDD3FC] bg-white px-4 text-[20px] font-bold text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
            >
              {state.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          )}

          {/* Month navigation */}
          <div className="inline-flex items-center gap-1 rounded-[14px] border-2 border-[#EAE7F2] bg-white p-1">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.2} />
            </button>
            <span className="min-w-[175px] text-center text-[22px] font-bold text-[#14121d] px-2">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Actions: Upload Calendar PDF & Export to Excel */}
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handlePdfUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            disabled={Boolean(pdfProgress) || !effectiveClientId}
            className="h-12 px-4 rounded-[14px] border-2 border-[#FCEBB0] bg-white text-[#14121d] text-[19px] font-bold inline-flex items-center gap-2 hover:bg-[#FFFBE6] transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {pdfProgress ? (
              <Loader2 className="w-[19px] h-[19px] animate-spin" strokeWidth={2.2} />
            ) : (
              <FileUp className="w-[19px] h-[19px]" strokeWidth={2} />
            )}
            {pdfProgress ? "Analyzing PDF..." : "Upload Calendar PDF"}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="h-12 px-4 rounded-[14px] bg-[#7547F5] text-white text-[19px] font-bold inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Download className="w-[19px] h-[19px]" strokeWidth={2} />
            Export Excel
          </button>
        </div>
      </div>

      {/* Minimal Posting Progress Summary */}
      <div className="rounded-[18px] border-2 border-[#EAE7F2] bg-white px-4 py-3 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[16px]">
          <span className="inline-flex items-baseline gap-1.5">
            <strong className="text-[22px] font-extrabold text-[#14121d] leading-none">
              {monthStats.total}
            </strong>
            <span className="font-medium text-[#656077]">Scheduled</span>
          </span>

          <span className="inline-flex items-baseline gap-1.5">
            <strong className="text-[22px] font-extrabold text-[#416607] leading-none">
              {monthStats.published}
            </strong>
            <span className="font-medium text-[#656077]">Published</span>
          </span>

          <span className="inline-flex items-baseline gap-1.5">
            <strong className="text-[22px] font-extrabold text-[#9A6F00] leading-none">
              {monthStats.pending}
            </strong>
            <span className="font-medium text-[#656077]">Pending</span>
          </span>

          <span className="inline-flex items-baseline gap-1.5">
            <strong
              className={`text-[22px] font-extrabold leading-none ${
                monthStats.overdue > 0 ? "text-[#D13F20]" : "text-[#656077]"
              }`}
            >
              {monthStats.overdue}
            </strong>
            <span className="font-medium text-[#656077]">Overdue</span>
          </span>
        </div>

        <div className="flex items-center gap-3 min-w-[200px] lg:w-[240px]">
          <div className="flex-1 h-2 rounded-full bg-[#EFEAFA] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7547F5] transition-all duration-300"
              style={{ width: `${monthStats.completionPct}%` }}
            />
          </div>
          <span className="text-[18px] font-extrabold text-[#7547F5] min-w-[44px] text-right leading-none">
            {monthStats.completionPct}%
          </span>
        </div>
      </div>

      {/* Color Legend + Status Filter (All / Posted / Pending) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-[16px] font-medium text-[#656077]">
          {CONTENT_TYPES.map((type) => (
            <span key={type} className="inline-flex items-center gap-2">
              <span
                className="w-3.5 h-3.5 rounded-full inline-block"
                style={{ backgroundColor: CONTENT_TYPE_STYLES[type].bg }}
              />
              {type}
            </span>
          ))}
        </div>

        <div
          role="group"
          aria-label="Filter content by posting status"
          className="inline-flex items-center gap-1 rounded-[12px] border-2 border-[#EAE7F2] bg-white p-1"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "posted", label: "Posted" },
              { id: "pending", label: "Pending" },
            ] as const
          ).map((opt) => {
            const active = statusFilter === opt.id;
            const activeClass =
              opt.id === "posted"
                ? "bg-[#B9E85B] text-[#14121d]"
                : opt.id === "pending"
                  ? "bg-[#FFD84D] text-[#14121d]"
                  : "bg-[#7547F5] text-white";
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`h-8 px-3 rounded-[8px] text-[15px] font-bold transition-colors cursor-pointer ${
                  active ? activeClass : "text-[#656077] hover:text-[#14121d]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Upload & Extraction Progress Indicator */}
      {pdfProgress && (
        <div className="rounded-[16px] border-2 border-[#DDD3FC] bg-white px-4 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-3 text-[16px] font-bold text-[#14121d]">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 text-[#7547F5] animate-spin" strokeWidth={2.3} />
              {pdfProgress.stage}
            </span>
            <span className="text-[#7547F5]">{pdfProgress.percent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#EFEAFA] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#7547F5] transition-all duration-300"
              style={{ width: `${pdfProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {pdfMessage && (
        <div
          className={`rounded-[16px] border-2 px-4 py-3 flex items-center justify-between gap-3 text-[16px] font-medium ${
            pdfMessage.type === "error"
              ? "border-[#FFD1C7] bg-[#FFF2EF] text-[#9F2912]"
              : "border-[#DCF0B4] bg-[#F6FCEE] text-[#14121d]"
          }`}
        >
          <span>{pdfMessage.text}</span>
          <button
            type="button"
            onClick={() => setPdfMessage(null)}
            className="text-[15px] font-bold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Full-width Monthly Calendar Grid (No right-side panel or statistics) */}
      <div className="w-full rounded-[22px] border-2 border-[#FFD4E5] bg-white overflow-hidden">
        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-[#EAE7F2] bg-white">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-3 text-center text-[15px] sm:text-[16px] font-bold text-[#656077] uppercase tracking-wider"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7">
          {calendarCells.map((cell, index) => {
            if (!cell.dateIso || cell.dayNumber === null) {
              return (
                <div
                  key={`empty-${index}`}
                  className="min-h-[84px] sm:min-h-[126px] border-b border-r border-[#EAE7F2] bg-[#FCFBFE]"
                />
              );
            }

            const dayEntries = entriesByDate.get(cell.dateIso) ?? [];
            const hasScheduled = dayEntries.length > 0;
            const isToday = cell.dateIso === todayIso;

            return (
              <button
                key={cell.dateIso}
                type="button"
                onClick={() => openDateModal(cell.dateIso!)}
                className={`group min-h-[84px] sm:min-h-[126px] border-b border-r p-1.5 sm:p-2.5 text-left flex flex-col gap-1.5 hover:bg-[#F9F7FF] transition-colors cursor-pointer focus:outline-none focus:bg-[#F4F0FE] ${
                  hasScheduled
                    ? "bg-[#FDFBFF] border-[#DDD3FC]"
                    : "bg-white border-[#EAE7F2]"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1 rounded-full text-[15px] sm:text-[16px] font-bold ${
                      isToday
                        ? "bg-[#FF684A] text-white"
                        : "text-[#14121d]"
                    }`}
                  >
                    {cell.dayNumber}
                  </span>
                  <Plus
                    className="w-4 h-4 text-[#9892AC] opacity-0 group-hover:opacity-100 transition-opacity hidden sm:block"
                    strokeWidth={2.2}
                  />
                </div>

                {/* Desktop/tablet content pills */}
                <div className="hidden sm:flex flex-col gap-1 w-full">
                  {dayEntries.slice(0, 3).map((entry) => {
                    const style = CONTENT_TYPE_STYLES[entry.contentType];
                    return (
                      <div
                        key={entry.id}
                        className="w-full rounded-[8px] px-2 py-0.5 text-[14px] font-bold leading-snug flex items-center gap-1"
                        style={{
                          backgroundColor: style.bg,
                          color: style.text,
                        }}
                        title={`${entry.contentType} (${entry.isPosted ? "Posted" : "Pending"}): ${entry.idea}`}
                      >
                        {entry.isPosted && (
                          <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
                        )}
                        <span className="truncate">{entry.idea}</span>
                      </div>
                    );
                  })}
                  {dayEntries.length > 3 && (
                    <span className="text-[13px] font-bold text-[#656077] px-1">
                      +{dayEntries.length - 3} more
                    </span>
                  )}
                </div>

                {/* Mobile compact dots */}
                {dayEntries.length > 0 && (
                  <div className="flex sm:hidden flex-wrap gap-1 mt-auto">
                    {dayEntries.map((entry) => (
                      <span
                        key={entry.id}
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{
                          backgroundColor:
                            CONTENT_TYPE_STYLES[entry.contentType].bg,
                        }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Date Modal — Centered with dimmed background, Full-screen on mobile */}
      <Modal
        open={Boolean(activeDate)}
        onClose={closeDateModal}
        title={activeDate ? formatReadableDate(activeDate) : ""}
        subtitle={activeClient ? activeClient.name : undefined}
        fullScreenOnMobile
        borderColor="#DDD3FC"
        maxWidthClass="max-w-[600px]"
      >
        <div className="space-y-6">
          {/* Existing entries for this date */}
          {activeDateEntries.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[20px] font-bold text-[#14121d]">
                  Scheduled content ({activeDateEntries.length})
                </h3>
                {!showForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[12px] bg-[#7547F5] text-white text-[16px] font-bold hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.4} />
                    Add Content
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {activeDateEntries.map((entry) => {
                  const style = CONTENT_TYPE_STYLES[entry.contentType];
                  return (
                    <div
                      key={entry.id}
                      className="rounded-[18px] border-2 bg-white p-4"
                      style={{ borderColor: style.bg }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="inline-block rounded-full px-3 py-0.5 text-[14px] font-bold"
                              style={{
                                backgroundColor: style.bg,
                                color: style.text,
                              }}
                            >
                              {entry.contentType}
                            </span>

                            {entry.isPosted ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#B9E85B] text-[#14121d] px-2.5 py-0.5 text-[13px] font-bold">
                                <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                                Posted
                                {entry.postedAt && (
                                  <span className="font-semibold opacity-80">
                                    ·{" "}
                                    {new Date(entry.postedAt).toLocaleString(
                                      "en-US",
                                      {
                                        month: "short",
                                        day: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                      }
                                    )}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-[#FCEBB0] bg-[#FFFBE6] text-[#785700] px-2.5 py-0.5 text-[13px] font-bold">
                                Pending
                              </span>
                            )}
                          </div>

                          <h4 className="text-[22px] font-bold text-[#14121d] mt-2 leading-tight">
                            {entry.idea}
                          </h4>
                          {entry.description && (
                            <p className="text-[17px] font-normal text-[#656077] mt-1 whitespace-pre-wrap leading-snug">
                              {entry.description}
                            </p>
                          )}

                          {postDetailsEntryId === entry.id ? (
                            <form
                              onSubmit={(e) => void handleSavePostDetails(e, entry)}
                              className="mt-3 rounded-[14px] border border-[#EAE7F2] bg-[#FAF9FE] p-3.5 space-y-3"
                            >
                              <div className="space-y-1">
                                <label
                                  htmlFor={`posted-url-${entry.id}`}
                                  className="block text-[14px] font-bold text-[#14121d]"
                                >
                                  Published post URL{" "}
                                  <span className="font-normal text-[#656077]">
                                    (optional)
                                  </span>
                                </label>
                                <input
                                  id={`posted-url-${entry.id}`}
                                  type="url"
                                  value={postUrlDraft}
                                  onChange={(e) => setPostUrlDraft(e.target.value)}
                                  placeholder="https://instagram.com/p/..."
                                  className="w-full h-10 rounded-[10px] border border-[#EAE7F2] bg-white px-3 text-[15px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
                                />
                              </div>

                              <div className="space-y-1">
                                <label
                                  htmlFor={`posted-at-${entry.id}`}
                                  className="block text-[14px] font-bold text-[#14121d]"
                                >
                                  Actual posting date & time{" "}
                                  <span className="font-normal text-[#656077]">
                                    (optional)
                                  </span>
                                </label>
                                <input
                                  id={`posted-at-${entry.id}`}
                                  type="datetime-local"
                                  value={postDateTimeDraft}
                                  onChange={(e) =>
                                    setPostDateTimeDraft(e.target.value)
                                  }
                                  className="w-full h-10 rounded-[10px] border border-[#EAE7F2] bg-white px-3 text-[15px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
                                />
                              </div>

                              {postDetailsError && (
                                <p className="text-[13px] font-semibold text-[#B93218]">
                                  {postDetailsError}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={togglingId === entry.id}
                                  className="h-9 px-3.5 rounded-[10px] bg-[#B9E85B] text-[#14121d] text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-60"
                                >
                                  {togglingId === entry.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                                  )}
                                  {entry.isPosted ? "Save Details" : "Confirm Posted"}
                                </button>
                                <button
                                  type="button"
                                  onClick={closePostDetails}
                                  className="h-9 px-3 rounded-[10px] border border-[#EAE7F2] bg-white text-[14px] font-bold text-[#656077] hover:text-[#14121d] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="pt-3 flex flex-wrap items-center gap-2">
                              {entry.isPosted ? (
                                <>
                                  {entry.postedUrl && (
                                    <a
                                      href={entry.postedUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="h-9 px-3.5 rounded-[11px] bg-[#7547F5] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                                    >
                                      <ExternalLink
                                        className="w-3.5 h-3.5"
                                        strokeWidth={2.3}
                                      />
                                      View Post
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openPostDetails(entry)}
                                    className="h-9 px-3 rounded-[11px] border border-[#EAE7F2] bg-white text-[14px] font-bold text-[#14121d] hover:bg-[#F9F7FF] inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                                    {entry.postedUrl ? "Edit Link" : "Add Link / Time"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleUndoPosted(entry)}
                                    disabled={togglingId === entry.id}
                                    className="h-9 px-3 rounded-[11px] border border-[#EAE7F2] bg-white text-[14px] font-bold text-[#656077] hover:text-[#14121d] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                  >
                                    {togglingId === entry.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RotateCcw
                                        className="w-3.5 h-3.5"
                                        strokeWidth={2.2}
                                      />
                                    )}
                                    Undo Posted
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openPostDetails(entry)}
                                  className="h-9 px-3.5 rounded-[11px] bg-[#B9E85B] text-[#14121d] text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                                  Mark as Posted
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditEntry(entry)}
                            aria-label="Edit content entry"
                            className="p-2 rounded-[10px] text-[#656077] hover:text-[#7547F5] hover:bg-[#F4F0FE] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteContentEntry(entry.id)}
                            aria-label="Delete content entry"
                            className="p-2 rounded-[10px] text-[#656077] hover:text-[#FF684A] hover:bg-[#FFF2EF] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add / Edit Content Form — EXACTLY three fields */}
          {(showForm || activeDateEntries.length === 0) && (
            <form
              onSubmit={handleSubmitEntry}
              className="rounded-[18px] border-2 border-[#EAE7F2] bg-white p-5 space-y-4"
            >
              <h3 className="text-[22px] font-bold text-[#14121d]">
                {editingEntryId ? "Edit Content" : "Add Content"}
              </h3>

              {/* Field 1: Content Type */}
              <div>
                <label
                  htmlFor="bloom-content-type"
                  className="block text-[18px] font-bold text-[#14121d] mb-1.5"
                >
                  Content Type
                </label>
                <select
                  id="bloom-content-type"
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value as ContentType)}
                  className="w-full h-12 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[20px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none cursor-pointer"
                >
                  {CONTENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Field 2: Content Idea */}
              <div>
                <label
                  htmlFor="bloom-content-idea"
                  className="block text-[18px] font-bold text-[#14121d] mb-1.5"
                >
                  Content Idea
                </label>
                <input
                  id="bloom-content-idea"
                  type="text"
                  required
                  value={contentIdea}
                  onChange={(e) => setContentIdea(e.target.value)}
                  placeholder="Short heading shown on the calendar"
                  className="w-full h-12 rounded-[14px] border border-[#EAE7F2] bg-white px-4 text-[20px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none"
                />
              </div>

              {/* Field 3: Content Description */}
              <div>
                <label
                  htmlFor="bloom-content-description"
                  className="block text-[18px] font-bold text-[#14121d] mb-1.5"
                >
                  Content Description
                </label>
                <textarea
                  id="bloom-content-description"
                  rows={4}
                  value={contentDescription}
                  onChange={(e) => setContentDescription(e.target.value)}
                  placeholder="Caption notes, visual direction, or script details..."
                  className="w-full rounded-[14px] border border-[#EAE7F2] bg-white px-4 py-3 text-[20px] font-medium text-[#14121d] placeholder:text-[#9892AC] focus:border-[#7547F5] focus:outline-none resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                {activeDateEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowForm(false);
                    }}
                    className="h-11 px-4 rounded-[14px] border border-[#EAE7F2] text-[#656077] text-[17px] font-bold hover:text-[#14121d] cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {editingEntryId ? "Save Changes" : "Save Content"}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
      {/* AI Extracted Content Review Modal */}
      <CalendarPdfReviewModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        clientName={activeClient?.name ?? "Client"}
        pdfFileName={reviewPdfName}
        initialItems={reviewItems}
        saving={savingReview}
        onConfirmSave={handleConfirmImport}
      />
    </div>
  );
}
