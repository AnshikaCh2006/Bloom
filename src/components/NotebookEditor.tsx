"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import UnderlineExt from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import ImageExt from "@tiptap/extension-image";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  FileDown,
  FolderPlus,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListTodo,
  Loader2,
  Maximize2,
  Minimize2,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  Strikethrough,
  Trash2,
  Type,
  Underline,
  Undo2,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  DEFAULT_RICH_CONTENT,
  DrawingBlock,
  migrateDrawingBlocksToPageStrokes,
  NOTE_INK_COLORS,
  Notebook,
  NotebookPage,
  NoteStroke,
  NoteStrokePoint,
  PAPER_STYLE_OPTIONS,
  PaperStyle,
} from "@/types/notes";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { useBloom } from "@/context/BloomContext";
import {
  buildNotebookPdfFileName,
  exportNotebookToPdfBytes,
} from "@/lib/pdf/exportNotebookPdf";
import type { Json } from "@/lib/supabase/types";

const A4_BASE_WIDTH = 794;
const A4_BASE_HEIGHT = 1123;
const STROKE_WIDTHS = [2, 4, 7, 11];

interface NotebookEditorProps {
  notebook: Notebook;
  onBack: () => void;
  onNotebookUpdated: (updated: Notebook) => void;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

async function uint8ToBase64(bytes: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob(
      [
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        ) as ArrayBuffer,
      ],
      { type: "application/pdf" }
    );
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string") {
        const idx = result.indexOf(",");
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      } else {
        reject(new Error("Encode failed."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("Read failed."));
    reader.readAsDataURL(blob);
  });
}

function getPaperClass(style: PaperStyle): string {
  if (style === "ruled") return "bloom-paper-ruled";
  if (style === "grid") return "bloom-paper-grid";
  if (style === "dotted") return "bloom-paper-dotted";
  return "bloom-paper-plain";
}

interface DrawingCanvasProps {
  strokes: NoteStroke[];
  activeTool: "pen" | "highlighter" | "eraser";
  activeColor: string;
  strokeWidth: number;
  interactive: boolean;
  onChange: (nextStrokes: NoteStroke[]) => void;
}

function VectorDrawingLayer({
  strokes,
  activeTool,
  activeColor,
  strokeWidth,
  interactive,
  onChange,
}: DrawingCanvasProps) {
  const [draftPoints, setDraftPoints] = useState<NoteStrokePoint[] | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const draftPointsRef = useRef<NoteStrokePoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const toNorm = (
    clientX: number,
    clientY: number
  ): NoteStrokePoint | null => {
    const el = surfaceRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const releaseCapture = (pointerId: number) => {
    const el = surfaceRef.current;
    if (!el) return;
    try {
      if (el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if pointer capture is already released or unsupported
    }
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || activeTool === "eraser") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (activePointerIdRef.current !== null) return;

    const pt = toNorm(e.clientX, e.clientY);
    if (!pt) return;

    e.stopPropagation();
    activePointerIdRef.current = e.pointerId;
    const nextPoints = [pt];
    draftPointsRef.current = nextPoints;
    setDraftPoints(nextPoints);

    const el = surfaceRef.current;
    if (el) {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable for this input type
      }
    }
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (activePointerIdRef.current !== e.pointerId) return;
    const current = draftPointsRef.current;
    if (!current) return;

    const pt = toNorm(e.clientX, e.clientY);
    if (!pt) return;

    const nextPoints = [...current, pt];
    draftPointsRef.current = nextPoints;
    setDraftPoints(nextPoints);
  };

  const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    releaseCapture(e.pointerId);

    const pts = draftPointsRef.current;
    draftPointsRef.current = null;
    setDraftPoints(null);

    if (!interactive || !pts || pts.length < 2) return;
    const next: NoteStroke = {
      id: makeId("stroke"),
      tool: activeTool === "highlighter" ? "highlighter" : "pen",
      color: activeColor,
      width: strokeWidth,
      points: pts,
    };
    onChange([...strokes, next]);
  };

  const handleCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    releaseCapture(e.pointerId);
    draftPointsRef.current = null;
    setDraftPoints(null);
  };

  const removeStroke = (id: string) => {
    onChange(strokes.filter((s) => s.id !== id));
  };

  return (
    <div
      ref={surfaceRef}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      className={`absolute inset-0 ${
        !interactive
          ? "pointer-events-none"
          : activeTool === "eraser"
            ? "cursor-pointer"
            : "cursor-crosshair touch-none"
      }`}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible"
      >
        {strokes.map((stroke) => {
          const isHl = stroke.tool === "highlighter";
          const sw = (isHl ? stroke.width * 3 : stroke.width) / A4_BASE_WIDTH;
          return (
            <polyline
              key={stroke.id}
              points={stroke.points.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={stroke.color}
              strokeOpacity={isHl ? 0.36 : 0.96}
              strokeWidth={Math.max(0.0022, sw)}
              strokeLinecap="round"
              strokeLinejoin="round"
              onClick={(ev) => {
                if (!interactive || activeTool !== "eraser") return;
                ev.stopPropagation();
                removeStroke(stroke.id);
              }}
              style={{
                pointerEvents:
                  interactive && activeTool === "eraser" ? "auto" : "none",
              }}
            />
          );
        })}

        {draftPoints && draftPoints.length >= 2 && (
          <polyline
            points={draftPoints.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={activeColor}
            strokeOpacity={activeTool === "highlighter" ? 0.36 : 0.96}
            strokeWidth={Math.max(
              0.0022,
              (activeTool === "highlighter" ? strokeWidth * 3 : strokeWidth) /
                A4_BASE_WIDTH
            )}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </div>
  );
}

export function NotebookEditor({
  notebook,
  onBack,
  onNotebookUpdated,
}: NotebookEditorProps) {
  const { state, uploadFile, createFolder } = useBloom();
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  const [title, setTitle] = useState(notebook.title);
  const [pages, setPages] = useState<NotebookPage[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadingPages, setLoadingPages] = useState(true);
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "unsaved" | "offline" | "conflict"
  >("saved");
  const [toast, setToast] = useState<string | null>(null);

  // Mode & toolbar state
  const [mode, setMode] = useState<"text" | "draw">("text");
  const [drawTool, setDrawTool] = useState<"pen" | "highlighter" | "eraser">("pen");
  const [inkColor, setInkColor] = useState<string>("#14121d");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [drawHistoryTick, setDrawHistoryTick] = useState(0);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyPageIdsRef = useRef<Set<string>>(new Set());
  const drawUndoRef = useRef<Record<string, NoteStroke[][]>>({});
  const drawRedoRef = useRef<Record<string, NoteStroke[][]>>({});
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const activePage = pages[activeIndex] ?? null;

  // Responsive initial zoom on narrow mobile screens
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fit = Math.min(1, Math.max(0.42, (window.innerWidth - 36) / A4_BASE_WIDTH));
    setZoom(Number(fit.toFixed(2)));
  }, []);

  // Warn before leaving tab with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saveStatus === "unsaved" || saveStatus === "saving" || saveStatus === "offline") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveStatus]);

  // Listen to online/offline status
  useEffect(() => {
    const handleOffline = () => setSaveStatus("offline");
    const handleOnline = () => {
      if (dirtyPageIdsRef.current.size > 0) {
        setSaveStatus("unsaved");
      }
    };
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Android back button exits fullscreen first, then returns to library
  useEffect(() => {
    const onNativeBack = (e: Event) => {
      e.preventDefault();
      if (isFullscreen) {
        setIsFullscreen(false);
      } else {
        onBack();
      }
    };
    window.addEventListener("bloom:native-back", onNativeBack);
    return () => window.removeEventListener("bloom:native-back", onNativeBack);
  }, [isFullscreen, onBack]);

  // Load pages from Supabase (creates Page 1 automatically if empty)
  useEffect(() => {
    if (!supabase) {
      setLoadingPages(false);
      return;
    }
    let cancelled = false;

    const loadPages = async () => {
      setLoadingPages(true);
      const { data, error } = await supabase
        .from("notebook_pages")
        .select(
          "id, notebook_id, user_id, page_order, paper_style, rich_content, drawings, drawing_blocks, version, created_at, updated_at"
        )
        .eq("notebook_id", notebook.id)
        .order("page_order", { ascending: true });

      if (cancelled) return;
      if (error) {
        setToast(`Could not load pages: ${error.message}`);
        setLoadingPages(false);
        return;
      }

      if (!data || data.length === 0) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const { data: created } = await supabase
            .from("notebook_pages")
            .insert({
              notebook_id: notebook.id,
              user_id: user.id,
              page_order: 0,
              paper_style: "plain",
              rich_content: DEFAULT_RICH_CONTENT as unknown as Json,
              drawings: [] as unknown as Json,
              drawing_blocks: [] as unknown as Json,
            })
            .select(
              "id, notebook_id, user_id, page_order, paper_style, rich_content, drawings, drawing_blocks, version, created_at, updated_at"
            )
            .single();

          if (created && !cancelled) {
            setPages([
              {
                id: created.id,
                notebookId: created.notebook_id,
                userId: created.user_id,
                pageOrder: created.page_order,
                paperStyle: created.paper_style,
                richContent: (created.rich_content ??
                  DEFAULT_RICH_CONTENT) as Record<string, unknown>,
                drawings: (created.drawings ?? []) as unknown as NoteStroke[],
                drawingBlocks: (created.drawing_blocks ??
                  []) as unknown as DrawingBlock[],
                version: created.version,
                createdAt: created.created_at,
                updatedAt: created.updated_at,
              },
            ]);
          }
        }
      } else {
        const migratedPagesToPersist: NotebookPage[] = [];
        const loadedPages: NotebookPage[] = data.map((row) => {
          const rawDrawings = (row.drawings ?? []) as unknown as NoteStroke[];
          const rawBlocks = (row.drawing_blocks ?? []) as unknown as DrawingBlock[];
          const { drawings, migrated } = migrateDrawingBlocksToPageStrokes(
            rawDrawings,
            rawBlocks
          );
          const pageObj: NotebookPage = {
            id: row.id,
            notebookId: row.notebook_id,
            userId: row.user_id,
            pageOrder: row.page_order,
            paperStyle: row.paper_style,
            richContent: (row.rich_content ?? DEFAULT_RICH_CONTENT) as Record<
              string,
              unknown
            >,
            drawings,
            drawingBlocks: [],
            version: row.version,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          };
          if (migrated) {
            migratedPagesToPersist.push(pageObj);
          }
          return pageObj;
        });

        setPages(loadedPages);

        // Persist migrated pages cleanly back to Supabase (non-empty strokes moved
        // to `drawings`, empty sketch boxes discarded) so migration runs only once.
        if (migratedPagesToPersist.length > 0 && supabase) {
          void (async () => {
            for (const mp of migratedPagesToPersist) {
              const nextVersion = mp.version + 1;
              const { data: updatedRow } = await supabase
                .from("notebook_pages")
                .update({
                  drawings: mp.drawings as unknown as Json,
                  drawing_blocks: [] as unknown as Json,
                  version: nextVersion,
                })
                .eq("id", mp.id)
                .eq("version", mp.version)
                .select("id, version, updated_at")
                .maybeSingle();

              if (updatedRow && !cancelled) {
                setPages((prev) =>
                  prev.map((p) =>
                    p.id === mp.id
                      ? {
                          ...p,
                          version: updatedRow.version,
                          updatedAt: updatedRow.updated_at,
                        }
                      : p
                  )
                );
              }
            }
          })();
        }
      }

      setLoadingPages(false);
    };

    void loadPages();
    return () => {
      cancelled = true;
    };
  }, [supabase, notebook.id]);

  // Save a single page with optimistic concurrency check (`version`)
  const persistPageToSupabase = useCallback(
    async (pageToSave: NotebookPage) => {
      if (!supabase) return false;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSaveStatus("offline");
        return false;
      }

      const nextVersion = pageToSave.version + 1;
      const { data, error } = await supabase
        .from("notebook_pages")
        .update({
          page_order: pageToSave.pageOrder,
          paper_style: pageToSave.paperStyle,
          rich_content: pageToSave.richContent as unknown as Json,
          drawings: pageToSave.drawings as unknown as Json,
          drawing_blocks: pageToSave.drawingBlocks as unknown as Json,
          version: nextVersion,
        })
        .eq("id", pageToSave.id)
        .eq("version", pageToSave.version)
        .select("id, version, updated_at")
        .maybeSingle();

      if (error) {
        setSaveStatus("offline");
        return false;
      }

      if (!data) {
        // Another device saved a newer version — avoid silently overwriting!
        setSaveStatus("conflict");
        setToast(
          "This page was updated on another device. Reload to avoid overwriting newer changes."
        );
        return false;
      }

      dirtyPageIdsRef.current.delete(pageToSave.id);
      setPages((prev) =>
        prev.map((p) =>
          p.id === pageToSave.id
            ? { ...p, version: data.version, updatedAt: data.updated_at }
            : p
        )
      );
      return true;
    },
    [supabase]
  );

  // Debounced autosave scheduler
  const schedulePageSave = useCallback(
    (updatedPage: NotebookPage) => {
      dirtyPageIdsRef.current.add(updatedPage.id);
      setSaveStatus(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "offline"
          : "unsaved"
      );

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        setSaveStatus("saving");
        const ok = await persistPageToSupabase(updatedPage);
        if (ok && dirtyPageIdsRef.current.size === 0) {
          setSaveStatus("saved");
        }
      }, 900);
    },
    [persistPageToSupabase]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Tiptap Rich Text Editor (MIT license, free)
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      UnderlineExt,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      ImageExt.configure({ inline: false }),
    ],
    content: activePage?.richContent ?? DEFAULT_RICH_CONTENT,
    editable: mode === "text",
    onUpdate: ({ editor: ed }) => {
      if (!activePage) return;
      const json = ed.getJSON() as Record<string, unknown>;
      const updated: NotebookPage = { ...activePage, richContent: json };
      setPages((prev) =>
        prev.map((p) => (p.id === activePage.id ? updated : p))
      );
      schedulePageSave(updated);
    },
  });

  // Sync editor content when switching pages
  useEffect(() => {
    if (!editor || !activePage) return;
    const currentJson = JSON.stringify(editor.getJSON());
    const targetJson = JSON.stringify(activePage.richContent ?? DEFAULT_RICH_CONTENT);
    if (currentJson !== targetJson) {
      editor.commands.setContent(activePage.richContent ?? DEFAULT_RICH_CONTENT, {
        emitUpdate: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage?.id, editor]);

  // Toggle editability cleanly between Text and Draw modes
  useEffect(() => {
    if (editor) {
      editor.setEditable(mode === "text");
    }
  }, [editor, mode]);

  // Save title edits
  const handleTitleBlur = async () => {
    const clean = title.trim() || "Untitled Notebook";
    setTitle(clean);
    if (clean === notebook.title || !supabase) return;
    const { data } = await supabase
      .from("notebooks")
      .update({ title: clean, version: notebook.version + 1 })
      .eq("id", notebook.id)
      .select()
      .single();
    if (data) {
      onNotebookUpdated({
        ...notebook,
        title: data.title,
        version: data.version,
        updatedAt: data.updated_at,
      });
    }
  };

  // Page management: Add, Duplicate, Delete, Reorder, Paper Style
  const updateNotebookPageCount = async (newCount: number) => {
    if (!supabase) return;
    const { data } = await supabase
      .from("notebooks")
      .update({ page_count: newCount })
      .eq("id", notebook.id)
      .select("page_count, updated_at")
      .single();
    if (data) {
      onNotebookUpdated({
        ...notebook,
        pageCount: data.page_count,
        updatedAt: data.updated_at,
      });
    }
  };

  const handleAddPage = async (template?: Partial<NotebookPage>) => {
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const order = pages.length;
    const { data, error } = await supabase
      .from("notebook_pages")
      .insert({
        notebook_id: notebook.id,
        user_id: user.id,
        page_order: order,
        paper_style: template?.paperStyle ?? "plain",
        rich_content: (template?.richContent ??
          DEFAULT_RICH_CONTENT) as unknown as Json,
        drawings: (template?.drawings ?? []) as unknown as Json,
        drawing_blocks: (template?.drawingBlocks ?? []) as unknown as Json,
      })
      .select(
        "id, notebook_id, user_id, page_order, paper_style, rich_content, drawings, drawing_blocks, version, created_at, updated_at"
      )
      .single();

    if (error || !data) {
      setToast("Could not add page.");
      return;
    }

    const newPage: NotebookPage = {
      id: data.id,
      notebookId: data.notebook_id,
      userId: data.user_id,
      pageOrder: data.page_order,
      paperStyle: data.paper_style,
      richContent: (data.rich_content ?? DEFAULT_RICH_CONTENT) as Record<
        string,
        unknown
      >,
      drawings: (data.drawings ?? []) as unknown as NoteStroke[],
      drawingBlocks: (data.drawing_blocks ?? []) as unknown as DrawingBlock[],
      version: data.version,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    const nextPages = [...pages, newPage];
    setPages(nextPages);
    setActiveIndex(nextPages.length - 1);
    await updateNotebookPageCount(nextPages.length);
  };

  const handleDuplicatePage = async () => {
    if (!activePage) return;
    await handleAddPage({
      paperStyle: activePage.paperStyle,
      richContent: activePage.richContent,
      drawingBlocks: [],
      drawings: activePage.drawings,
    });
  };

  const handleDeletePage = async () => {
    if (!activePage || pages.length <= 1 || !supabase) return;
    const { error } = await supabase
      .from("notebook_pages")
      .delete()
      .eq("id", activePage.id);
    if (error) {
      setToast("Could not delete page.");
      return;
    }
    const remaining = pages
      .filter((p) => p.id !== activePage.id)
      .map((p, idx) => ({ ...p, pageOrder: idx }));
    setPages(remaining);
    setActiveIndex(Math.max(0, activeIndex - 1));
    await updateNotebookPageCount(remaining.length);
  };

  const handleReorderPage = async (direction: -1 | 1) => {
    const targetIdx = activeIndex + direction;
    if (targetIdx < 0 || targetIdx >= pages.length || !supabase) return;

    const reordered = [...pages];
    const [moved] = reordered.splice(activeIndex, 1);
    reordered.splice(targetIdx, 0, moved);
    const normalized = reordered.map((p, idx) => ({ ...p, pageOrder: idx }));

    setPages(normalized);
    setActiveIndex(targetIdx);

    for (const p of [normalized[activeIndex], normalized[targetIdx]]) {
      await supabase
        .from("notebook_pages")
        .update({ page_order: p.pageOrder })
        .eq("id", p.id);
    }
  };

  const handlePaperStyleChange = (style: PaperStyle) => {
    if (!activePage) return;
    const updated = { ...activePage, paperStyle: style };
    setPages((prev) =>
      prev.map((p) => (p.id === activePage.id ? updated : p))
    );
    schedulePageSave(updated);
  };

  const handleOverlayStrokesChange = (nextStrokes: NoteStroke[]) => {
    if (!activePage) return;
    const pageId = activePage.id;
    const undoStack = drawUndoRef.current[pageId] ?? [];
    drawUndoRef.current[pageId] = [...undoStack.slice(-49), activePage.drawings ?? []];
    drawRedoRef.current[pageId] = [];
    setDrawHistoryTick((t) => t + 1);

    const updated = { ...activePage, drawings: nextStrokes, drawingBlocks: [] };
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? updated : p))
    );
    schedulePageSave(updated);
  };

  const canDrawUndo = activePage
    ? (drawUndoRef.current[activePage.id]?.length ?? 0) > 0
    : false;
  const canDrawRedo = activePage
    ? (drawRedoRef.current[activePage.id]?.length ?? 0) > 0
    : false;
  void drawHistoryTick;

  const handleDrawUndo = () => {
    if (!activePage) return;
    const pageId = activePage.id;
    const undoStack = drawUndoRef.current[pageId] ?? [];
    if (undoStack.length === 0) return;

    const previous = undoStack[undoStack.length - 1];
    drawUndoRef.current[pageId] = undoStack.slice(0, -1);
    const redoStack = drawRedoRef.current[pageId] ?? [];
    drawRedoRef.current[pageId] = [...redoStack.slice(-49), activePage.drawings ?? []];
    setDrawHistoryTick((t) => t + 1);

    const updated = { ...activePage, drawings: previous, drawingBlocks: [] };
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? updated : p))
    );
    schedulePageSave(updated);
  };

  const handleDrawRedo = () => {
    if (!activePage) return;
    const pageId = activePage.id;
    const redoStack = drawRedoRef.current[pageId] ?? [];
    if (redoStack.length === 0) return;

    const next = redoStack[redoStack.length - 1];
    drawRedoRef.current[pageId] = redoStack.slice(0, -1);
    const undoStack = drawUndoRef.current[pageId] ?? [];
    drawUndoRef.current[pageId] = [...undoStack.slice(-49), activePage.drawings ?? []];
    setDrawHistoryTick((t) => t + 1);

    const updated = { ...activePage, drawings: next, drawingBlocks: [] };
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? updated : p))
    );
    schedulePageSave(updated);
  };

  // Upload image to private `note-images` bucket & insert into rich text editor
  const handleInsertImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !supabase || !editor) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
    const path = `${user.id}/${notebook.id}/${Date.now()}_${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("note-images")
      .upload(path, file, { contentType: file.type });

    if (uploadError) {
      setToast(`Image upload failed: ${uploadError.message}`);
      return;
    }

    const { data: signed } = await supabase.storage
      .from("note-images")
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signed?.signedUrl) {
      editor.chain().focus().setImage({ src: signed.signedUrl }).run();
    }
  };

  // Export multipage A4 PDF (download directly OR save into client File Library)
  const handleExportPdf = async (destination: "download" | "library") => {
    setExporting(true);
    setToast(null);
    try {
      const pdfBytes = await exportNotebookToPdfBytes(
        { ...notebook, title },
        pages
      );
      const fileName = buildNotebookPdfFileName(title);

      if (destination === "library") {
        const blob = new Blob(
          [
            pdfBytes.buffer.slice(
              pdfBytes.byteOffset,
              pdfBytes.byteOffset + pdfBytes.byteLength
            ) as ArrayBuffer,
          ],
          { type: "application/pdf" }
        );
        const pdfFile = new File([blob], fileName, { type: "application/pdf" });

        let targetFolder = notebook.clientId
          ? state.folders.find(
              (f) => f.clientId === notebook.clientId && f.isClientRoot
            )
          : state.folders.find((f) => f.parentId === null);

        if (!targetFolder && notebook.clientId) {
          const clientName =
            state.clients.find((c) => c.id === notebook.clientId)?.name ??
            "Client";
          targetFolder =
            (await createFolder({
              name: clientName,
              clientId: notebook.clientId,
              parentId: null,
              color: notebook.coverColor,
            })) ?? undefined;
        }

        if (!targetFolder) {
          targetFolder =
            (await createFolder({
              name: "Notebook Exports",
              clientId: null,
              parentId: null,
              color: notebook.coverColor,
            })) ?? undefined;
        }

        if (targetFolder) {
          await uploadFile({
            folderId: targetFolder.id,
            clientId: notebook.clientId,
            file: pdfFile,
          });
          setToast(`Saved "${fileName}" to File Library.`);
        } else {
          setToast("Could not locate a destination folder.");
        }
        return;
      }

      if (Capacitor.isNativePlatform()) {
        const base64 = await uint8ToBase64(pdfBytes);
        await Filesystem.writeFile({
          path: `Bloom/${fileName}`,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        setToast(`Saved PDF to Documents/Bloom/${fileName}`);
        return;
      }

      const blob = new Blob(
        [
          pdfBytes.buffer.slice(
            pdfBytes.byteOffset,
            pdfBytes.byteOffset + pdfBytes.byteLength
          ) as ArrayBuffer,
        ],
        { type: "application/pdf" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      setToast(`Downloaded ${fileName}`);
    } catch {
      setToast("Could not export notebook PDF. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const statusBadge = () => {
    if (saveStatus === "saving") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#656077]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Saving...
        </span>
      );
    }
    if (saveStatus === "offline") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#FF684A]">
          <WifiOff className="w-3.5 h-3.5" />
          Offline / Unsaved
        </span>
      );
    }
    if (saveStatus === "conflict") {
      return (
        <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#FF684A]">
          Sync conflict
        </span>
      );
    }
    if (saveStatus === "unsaved") {
      return (
        <span className="text-[14px] font-bold text-[#656077]">Unsaved</span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#5A8500]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        All Changes Saved
      </span>
    );
  };

  const wrapperClass = isFullscreen
    ? "fixed inset-0 z-50 bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    : "flex flex-col rounded-[22px] border-2 border-[#EAE7F2] bg-white overflow-hidden";

  return (
    <div className={wrapperClass}>
      {/* Top Notebook Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#EAE7F2] bg-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Notes library"
            className="w-9 h-9 rounded-[11px] border border-[#EAE7F2] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
          </button>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={handleTitleBlur}
            aria-label="Notebook title"
            className="min-w-0 flex-1 text-[22px] font-extrabold text-[#14121d] bg-transparent border border-transparent focus:border-[#DDD3FC] rounded-[10px] px-2 py-0.5 focus:outline-none truncate"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {statusBadge()}
          <button
            type="button"
            onClick={() => handleExportPdf("library")}
            disabled={exporting || pages.length === 0}
            title="Save PDF to File Library"
            className="h-9 px-3 rounded-[10px] border border-[#FCEBB0] bg-white text-[#14121d] text-[14px] font-bold inline-flex items-center gap-1.5 hover:bg-[#FFFBE6] cursor-pointer disabled:opacity-50"
          >
            <FolderPlus className="w-4 h-4" />
            <span className="hidden lg:inline">Save to Files</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportPdf("download")}
            disabled={exporting || pages.length === 0}
            className="h-9 px-3 rounded-[10px] bg-[#7547F5] text-white text-[14px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Hybrid Editing Toolbar */}
      <div className="border-b border-[#EAE7F2] bg-white px-3 sm:px-4 py-2 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Text vs Draw mode toggle */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex rounded-[11px] border border-[#EAE7F2] p-0.5 bg-[#F9F8FC]">
              <button
                type="button"
                onClick={() => setMode("text")}
                className={`h-8 px-3 rounded-[9px] text-[14px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  mode === "text"
                    ? "bg-[#7547F5] text-white"
                    : "text-[#656077] hover:text-[#14121d]"
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                Text
              </button>
              <button
                type="button"
                onClick={() => setMode("draw")}
                className={`h-8 px-3 rounded-[9px] text-[14px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  mode === "draw"
                    ? "bg-[#FF85B3] text-[#14121d]"
                    : "text-[#656077] hover:text-[#14121d]"
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                Draw
              </button>
            </div>

            <button
              type="button"
              onClick={() => setToolbarOpen((v) => !v)}
              className="h-8 px-2.5 rounded-[10px] border border-[#EAE7F2] text-[13px] font-bold text-[#656077] inline-flex items-center gap-1 cursor-pointer"
            >
              {toolbarOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              Tools
            </button>
          </div>

          {/* Page Navigation + Paper Style + Zoom */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {activePage && (
              <select
                value={activePage.paperStyle}
                onChange={(e) =>
                  handlePaperStyleChange(e.target.value as PaperStyle)
                }
                aria-label="Paper style"
                className="h-8 rounded-[10px] border border-[#EAE7F2] bg-white px-2.5 text-[14px] font-bold text-[#14121d] cursor-pointer"
              >
                {PAPER_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} paper
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[#EAE7F2] px-1 h-8 text-[13px] font-bold">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-[40px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                className="p-1 text-[#656077] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Expanded Contextual Tools */}
        {toolbarOpen && mode === "text" && editor && (
          <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-[#F4F2F8]">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleInsertImage}
              className="hidden"
            />
            {[
              { icon: Heading1, action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), active: editor.isActive("heading", { level: 1 }), label: "Heading 1" },
              { icon: Heading2, action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), active: editor.isActive("heading", { level: 2 }), label: "Heading 2" },
              { icon: Heading3, action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(), active: editor.isActive("heading", { level: 3 }), label: "Heading 3" },
              { icon: Bold, action: () => editor.chain().focus().toggleBold().run(), active: editor.isActive("bold"), label: "Bold" },
              { icon: Italic, action: () => editor.chain().focus().toggleItalic().run(), active: editor.isActive("italic"), label: "Italic" },
              { icon: Underline, action: () => editor.chain().focus().toggleUnderline().run(), active: editor.isActive("underline"), label: "Underline" },
              { icon: Strikethrough, action: () => editor.chain().focus().toggleStrike().run(), active: editor.isActive("strike"), label: "Strikethrough" },
              { icon: List, action: () => editor.chain().focus().toggleBulletList().run(), active: editor.isActive("bulletList"), label: "Bullet list" },
              { icon: ListOrdered, action: () => editor.chain().focus().toggleOrderedList().run(), active: editor.isActive("orderedList"), label: "Numbered list" },
              { icon: ListTodo, action: () => editor.chain().focus().toggleTaskList().run(), active: editor.isActive("taskList"), label: "Checklist" },
              { icon: AlignLeft, action: () => editor.chain().focus().setTextAlign("left").run(), active: editor.isActive({ textAlign: "left" }), label: "Align left" },
              { icon: AlignCenter, action: () => editor.chain().focus().setTextAlign("center").run(), active: editor.isActive({ textAlign: "center" }), label: "Align center" },
              { icon: AlignRight, action: () => editor.chain().focus().setTextAlign("right").run(), active: editor.isActive({ textAlign: "right" }), label: "Align right" },
              { icon: ImagePlus, action: () => imageInputRef.current?.click(), active: false, label: "Insert image" },
              { icon: Undo2, action: () => editor.chain().focus().undo().run(), active: false, label: "Undo" },
              { icon: Redo2, action: () => editor.chain().focus().redo().run(), active: false, label: "Redo" },
            ].map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.action}
                  title={btn.label}
                  aria-label={btn.label}
                  className={`w-8 h-8 rounded-[9px] border flex items-center justify-center cursor-pointer transition-colors ${
                    btn.active
                      ? "bg-[#7547F5] border-[#7547F5] text-white"
                      : "bg-white border-[#EAE7F2] text-[#14121d] hover:bg-[#F4F0FE]"
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={2} />
                </button>
              );
            })}

            {/* Text & Highlight colors */}
            <div className="flex items-center gap-1 ml-1 pl-2 border-l border-[#EAE7F2]">
              {NOTE_INK_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={`Text color ${c.label}`}
                  onClick={() => editor.chain().focus().setColor(c.hex).run()}
                  className="w-5 h-5 rounded-full border border-black/15 cursor-pointer"
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              <button
                type="button"
                title="Highlight text"
                onClick={() =>
                  editor.chain().focus().toggleHighlight({ color: "#FFD84D" }).run()
                }
                className={`w-8 h-8 rounded-[9px] border flex items-center justify-center cursor-pointer ml-1 ${
                  editor.isActive("highlight")
                    ? "bg-[#FFD84D] border-[#14121d] text-[#14121d]"
                    : "bg-white border-[#EAE7F2] text-[#14121d]"
                }`}
              >
                <Highlighter className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {toolbarOpen && mode === "draw" && (
          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#F4F2F8]">
            {(
              [
                { id: "pen", label: "Pen", icon: PenTool },
                { id: "highlighter", label: "Highlighter", icon: Highlighter },
                { id: "eraser", label: "Eraser", icon: Eraser },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDrawTool(t.id)}
                  className={`h-8 px-3 rounded-[9px] border text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    drawTool === t.id
                      ? "bg-[#7547F5] border-[#7547F5] text-white"
                      : "bg-white border-[#EAE7F2] text-[#14121d]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}

            <div className="flex items-center gap-1 pl-2 border-l border-[#EAE7F2]">
              {NOTE_INK_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setInkColor(c.hex)}
                  aria-label={c.label}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                    inkColor === c.hex
                      ? "border-[#14121d] scale-110"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            {drawTool !== "eraser" && (
              <div className="inline-flex items-center gap-1 rounded-[9px] border border-[#EAE7F2] px-1.5 h-8">
                {STROKE_WIDTHS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setStrokeWidth(w)}
                    aria-label={`Stroke ${w}px`}
                    className={`w-6 h-6 rounded-[6px] flex items-center justify-center cursor-pointer ${
                      strokeWidth === w ? "bg-[#EFEAFA]" : ""
                    }`}
                  >
                    <span
                      className="rounded-full bg-[#14121d] block"
                      style={{ width: Math.min(12, w + 2), height: Math.min(12, w + 2) }}
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="inline-flex items-center gap-1 pl-2 border-l border-[#EAE7F2]">
              <button
                type="button"
                onClick={handleDrawUndo}
                disabled={!canDrawUndo}
                title="Undo stroke"
                aria-label="Undo stroke"
                className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] bg-white flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDrawRedo}
                disabled={!canDrawRedo}
                title="Redo stroke"
                aria-label="Redo stroke"
                className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] bg-white flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="px-4 py-2 bg-[#FFFBE6] border-b border-[#FCEBB0] text-[15px] font-semibold text-[#14121d] flex items-center justify-between gap-2 shrink-0">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[14px] font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* A4 Page Workspace */}
      <div className="flex-1 overflow-auto bg-[#F8F7FC] p-4 sm:p-6">
        {loadingPages || !activePage ? (
          <div className="h-[420px] flex flex-col items-center justify-center gap-3 text-[#656077]">
            <Loader2 className="w-7 h-7 text-[#7547F5] animate-spin" />
            <p className="text-[18px] font-medium">Loading notebook...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            {/* Scaled A4 Sheet */}
            <div
              style={{
                width: Math.round(A4_BASE_WIDTH * zoom),
                minHeight: Math.round(A4_BASE_HEIGHT * zoom),
              }}
              className="relative shrink-0"
            >
              <div
                style={{
                  width: A4_BASE_WIDTH,
                  minHeight: A4_BASE_HEIGHT,
                  transform: `scale(${zoom})`,
                  transformOrigin: "top left",
                }}
                className={`relative rounded-[14px] border-2 border-[#EAE7F2] px-12 py-12 ${getPaperClass(
                  activePage.paperStyle
                )}`}
              >
                {/* Rich Text Content Layer */}
                <div className="bloom-editor relative z-10">
                  <EditorContent editor={editor} />
                </div>

                {/* Single Continuous Full-Page Drawing Layer (write/highlight anywhere over or beside text) */}
                <div
                  className={`absolute inset-0 z-20 ${
                    mode === "draw" ? "pointer-events-auto" : "pointer-events-none"
                  }`}
                >
                  <VectorDrawingLayer
                    strokes={activePage.drawings ?? []}
                    activeTool={drawTool}
                    activeColor={inkColor}
                    strokeWidth={strokeWidth}
                    interactive={mode === "draw"}
                    onChange={handleOverlayStrokesChange}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Page Management Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-[#EAE7F2] bg-white shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            disabled={activeIndex <= 0}
            aria-label="Previous page"
            className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[15px] font-bold text-[#14121d] px-1">
            Page {pages.length === 0 ? 0 : activeIndex + 1} of {pages.length}
          </span>
          <button
            type="button"
            onClick={() =>
              setActiveIndex((i) => Math.min(pages.length - 1, i + 1))
            }
            disabled={activeIndex >= pages.length - 1}
            aria-label="Next page"
            className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => handleReorderPage(-1)}
            disabled={activeIndex <= 0}
            title="Move page earlier"
            className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleReorderPage(1)}
            disabled={activeIndex >= pages.length - 1}
            title="Move page later"
            className="w-8 h-8 rounded-[9px] border border-[#EAE7F2] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDuplicatePage}
            title="Duplicate page"
            className="h-8 px-2.5 rounded-[9px] border border-[#EAE7F2] text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>
          <button
            type="button"
            onClick={handleDeletePage}
            disabled={pages.length <= 1}
            title="Delete page"
            className="h-8 px-2.5 rounded-[9px] border border-[#FFD1C7] text-[#FF684A] text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleAddPage()}
            className="h-8 px-3 rounded-[9px] bg-[#7547F5] text-white text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Page
          </button>
        </div>
      </div>

      {/* Unused icon silence kept clean */}
      <span className="hidden">
        <Download />
      </span>
    </div>
  );
}
