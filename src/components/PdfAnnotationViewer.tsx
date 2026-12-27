"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Directory, Filesystem } from "@capacitor/filesystem";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Eraser,
  FileDown,
  Highlighter,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer2,
  PenTool,
  Redo2,
  Search,
  Square,
  StickyNote,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { LibraryFile } from "@/types/bloom";
import {
  ANNOTATION_COLOR_KEYS,
  ANNOTATION_COLORS,
  NormalizedPoint,
  NormalizedRect,
  PdfAnnotation,
  PdfAnnotationColor,
  PdfAnnotationData,
  PdfAnnotationType,
} from "@/types/pdfAnnotations";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import {
  buildAnnotatedFileName,
  exportAnnotatedPdfBytes,
} from "@/lib/pdf/exportAnnotatedPdf";

type ToolMode = "select" | PdfAnnotationType | "eraser";

const STROKE_WIDTHS = [2, 4, 7, 10];

interface PdfAnnotationViewerProps {
  file: LibraryFile;
  signedUrl: string;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  getFreshFileUrl: (storagePath: string) => Promise<string | null>;
  onStatusMessage: (msg: string | null) => void;
}

function generateTempId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

async function uint8ToBase64(bytes: Uint8Array): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: "application/pdf",
    });
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string") {
        const idx = result.indexOf(",");
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      } else {
        reject(new Error("Failed to encode PDF."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("Read failed."));
    reader.readAsDataURL(blob);
  });
}

interface PageSurfaceProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfDoc: any;
  pageNumber: number;
  zoom: number;
  tool: ToolMode;
  activeColor: PdfAnnotationColor;
  strokeWidth: number;
  annotations: PdfAnnotation[];
  onAddAnnotation: (
    pageNumber: number,
    type: PdfAnnotationType,
    color: PdfAnnotationColor,
    data: PdfAnnotationData,
    comment?: string
  ) => void;
  onDeleteAnnotation: (id: string) => void;
  onSelectNote: (annotation: PdfAnnotation) => void;
  registerPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
  isSearchMatch: boolean;
}

function PdfPageSurface({
  pdfDoc,
  pageNumber,
  zoom,
  tool,
  activeColor,
  strokeWidth,
  annotations,
  onAddAnnotation,
  onDeleteAnnotation,
  onSelectNote,
  registerPageRef,
  isSearchMatch,
}: PageSurfaceProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageDims, setPageDims] = useState<{ w: number; h: number }>({
    w: 600,
    h: 800,
  });

  // Active drag/draw states (normalized 0..1)
  const [draftPoints, setDraftPoints] = useState<NormalizedPoint[] | null>(null);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const dragOriginRef = useRef<NormalizedPoint | null>(null);

  useEffect(() => {
    registerPageRef(pageNumber, containerRef.current);
    return () => registerPageRef(pageNumber, null);
  }, [pageNumber, registerPageRef]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;

    const renderPage = async () => {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const maxWidth = Math.min(window.innerWidth - 32, 920);
        const fitScale = Math.max(0.45, maxWidth / baseViewport.width);
        const viewport = page.getViewport({ scale: fitScale * zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        const cssW = Math.floor(viewport.width);
        const cssH = Math.floor(viewport.height);

        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        setPageDims({ w: cssW, h: cssH });

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancelled render task on zoom/unmount
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) {
        try {
          renderTask.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const draftPointsRef = useRef<NormalizedPoint[] | null>(null);

  const toNormalized = (
    clientX: number,
    clientY: number
  ): NormalizedPoint | null => {
    const el = overlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const releaseCapture = (pointerId: number) => {
    const el = overlayRef.current;
    if (!el) return;
    try {
      if (el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if pointer capture is already released or unsupported
    }
  };

  const capturePointer = (pointerId: number) => {
    const el = overlayRef.current;
    if (!el) return;
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore if pointer capture is unavailable for this input type
    }
  };

  const isDrawTool = tool === "freehand";
  const isRectTool =
    tool === "highlight" ||
    tool === "area_highlight" ||
    tool === "underline" ||
    tool === "strikethrough";

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === "select" || tool === "eraser") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const pt = toNormalized(e.clientX, e.clientY);
    if (!pt) return;

    if (tool === "note") {
      e.stopPropagation();
      onAddAnnotation(pageNumber, "note", activeColor, { x: pt.x, y: pt.y }, "");
      return;
    }

    if (activePointerIdRef.current !== null) return;

    if (isDrawTool) {
      e.stopPropagation();
      activePointerIdRef.current = e.pointerId;
      capturePointer(e.pointerId);
      const nextPoints = [pt];
      draftPointsRef.current = nextPoints;
      setDraftPoints(nextPoints);
      return;
    }

    if (isRectTool) {
      e.stopPropagation();
      activePointerIdRef.current = e.pointerId;
      capturePointer(e.pointerId);
      dragOriginRef.current = pt;
      setDraftRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;

    if (isDrawTool && draftPointsRef.current) {
      const pt = toNormalized(e.clientX, e.clientY);
      if (!pt) return;
      const nextPoints = [...draftPointsRef.current, pt];
      draftPointsRef.current = nextPoints;
      setDraftPoints(nextPoints);
      return;
    }

    if (isRectTool && dragOriginRef.current) {
      const origin = dragOriginRef.current;
      const pt = toNormalized(e.clientX, e.clientY);
      if (!pt) return;
      const x = Math.min(origin.x, pt.x);
      const y = Math.min(origin.y, pt.y);
      const width = Math.abs(pt.x - origin.x);
      const height = Math.abs(pt.y - origin.y);
      setDraftRect({ x, y, width, height });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    releaseCapture(e.pointerId);

    if (isDrawTool && draftPointsRef.current) {
      const pts = draftPointsRef.current;
      draftPointsRef.current = null;
      setDraftPoints(null);
      if (pts.length >= 2) {
        onAddAnnotation(pageNumber, "freehand", activeColor, {
          points: pts,
          strokeWidth,
        });
      }
      return;
    }

    if (isRectTool && dragOriginRef.current && draftRect) {
      dragOriginRef.current = null;
      const finalRect = draftRect;
      setDraftRect(null);
      // Require minimum drag size so accidental taps don't create tiny shapes
      if (finalRect.width > 0.012 && (finalRect.height > 0.008 || tool === "underline" || tool === "strikethrough")) {
        const normalized: NormalizedRect = {
          x: finalRect.x,
          y: finalRect.y,
          width: finalRect.width,
          height:
            tool === "underline" || tool === "strikethrough"
              ? Math.max(finalRect.height, 0.012)
              : finalRect.height,
        };
        onAddAnnotation(pageNumber, tool, activeColor, { rects: [normalized] });
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    releaseCapture(e.pointerId);
    draftPointsRef.current = null;
    setDraftPoints(null);
    dragOriginRef.current = null;
    setDraftRect(null);
  };

  const activeColorDef = ANNOTATION_COLORS[activeColor];

  return (
    <div
      ref={containerRef}
      data-page-number={pageNumber}
      className={`relative mx-auto w-fit bg-white rounded-[12px] overflow-hidden border-2 transition-colors ${
        isSearchMatch ? "border-[#7547F5]" : "border-[#EAE7F2]"
      }`}
    >
      <canvas ref={canvasRef} className="block" />

      {/* Interactive Annotation Overlay (exact same 0..1 normalized space as PDF canvas) */}
      <div
        ref={overlayRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className={`absolute inset-0 ${
          tool === "select"
            ? "pointer-events-none"
            : tool === "eraser"
              ? "cursor-pointer"
              : "cursor-crosshair touch-none"
        }`}
        style={{ width: pageDims.w, height: pageDims.h }}
      >
        {/* SVG layer for highlights, underlines, strikethroughs, area highlights & freehand */}
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          className="absolute inset-0 overflow-visible"
        >
          {annotations.map((ann) => {
            const c = ANNOTATION_COLORS[ann.color] ?? ANNOTATION_COLORS.yellow;
            const handleEraseClick = (ev: React.MouseEvent) => {
              if (tool !== "eraser") return;
              ev.stopPropagation();
              onDeleteAnnotation(ann.id);
            };

            if (
              (ann.type === "highlight" || ann.type === "area_highlight") &&
              Array.isArray(ann.data.rects)
            ) {
              return ann.data.rects.map((r, i) => (
                <rect
                  key={`${ann.id}-${i}`}
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill={c.rgbaHighlight}
                  stroke={ann.type === "area_highlight" ? c.hex : "none"}
                  strokeWidth={ann.type === "area_highlight" ? 0.0025 : 0}
                  onClick={handleEraseClick}
                  style={{
                    pointerEvents: tool === "eraser" ? "auto" : "none",
                  }}
                />
              ));
            }

            if (ann.type === "underline" && Array.isArray(ann.data.rects)) {
              return ann.data.rects.map((r, i) => (
                <line
                  key={`${ann.id}-${i}`}
                  x1={r.x}
                  y1={r.y + r.height}
                  x2={r.x + r.width}
                  y2={r.y + r.height}
                  stroke={c.hex}
                  strokeWidth={0.0045}
                  strokeLinecap="round"
                  onClick={handleEraseClick}
                  style={{
                    pointerEvents: tool === "eraser" ? "auto" : "none",
                  }}
                />
              ));
            }

            if (ann.type === "strikethrough" && Array.isArray(ann.data.rects)) {
              return ann.data.rects.map((r, i) => (
                <line
                  key={`${ann.id}-${i}`}
                  x1={r.x}
                  y1={r.y + r.height * 0.5}
                  x2={r.x + r.width}
                  y2={r.y + r.height * 0.5}
                  stroke={c.hex}
                  strokeWidth={0.0045}
                  strokeLinecap="round"
                  onClick={handleEraseClick}
                  style={{
                    pointerEvents: tool === "eraser" ? "auto" : "none",
                  }}
                />
              ));
            }

            if (
              ann.type === "freehand" &&
              Array.isArray(ann.data.points) &&
              ann.data.points.length >= 2
            ) {
              const ptsAttr = ann.data.points
                .map((p) => `${p.x},${p.y}`)
                .join(" ");
              const sw = ((ann.data.strokeWidth ?? 3) / Math.max(300, pageDims.w));
              return (
                <polyline
                  key={ann.id}
                  points={ptsAttr}
                  fill="none"
                  stroke={c.hex}
                  strokeWidth={Math.max(0.002, sw)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  onClick={handleEraseClick}
                  style={{
                    pointerEvents: tool === "eraser" ? "auto" : "none",
                  }}
                />
              );
            }

            return null;
          })}

          {/* Live freehand draft */}
          {draftPoints && draftPoints.length >= 2 && (
            <polyline
              points={draftPoints.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke={activeColorDef.hex}
              strokeWidth={Math.max(0.002, strokeWidth / Math.max(300, pageDims.w))}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Live rectangle draft */}
          {draftRect && draftRect.width > 0 && (
            tool === "underline" ? (
              <line
                x1={draftRect.x}
                y1={draftRect.y + draftRect.height}
                x2={draftRect.x + draftRect.width}
                y2={draftRect.y + draftRect.height}
                stroke={activeColorDef.hex}
                strokeWidth={0.0045}
              />
            ) : tool === "strikethrough" ? (
              <line
                x1={draftRect.x}
                y1={draftRect.y + draftRect.height * 0.5}
                x2={draftRect.x + draftRect.width}
                y2={draftRect.y + draftRect.height * 0.5}
                stroke={activeColorDef.hex}
                strokeWidth={0.0045}
              />
            ) : (
              <rect
                x={draftRect.x}
                y={draftRect.y}
                width={draftRect.width}
                height={draftRect.height}
                fill={activeColorDef.rgbaHighlight}
                stroke={activeColorDef.hex}
                strokeWidth={0.0025}
              />
            )
          )}
        </svg>

        {/* Sticky Note Markers (HTML buttons so they stay crisp at any zoom) */}
        {annotations
          .filter((a) => a.type === "note")
          .map((note) => {
            const c = ANNOTATION_COLORS[note.color] ?? ANNOTATION_COLORS.yellow;
            const left = `${(note.data.x ?? 0.1) * 100}%`;
            const top = `${(note.data.y ?? 0.1) * 100}%`;
            return (
              <button
                key={note.id}
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (tool === "eraser") {
                    onDeleteAnnotation(note.id);
                  } else {
                    onSelectNote(note);
                  }
                }}
                style={{
                  left,
                  top,
                  backgroundColor: c.hex,
                  color: c.textOnSolid,
                }}
                title={note.comment || "Sticky note"}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-[10px] border-2 border-[#14121d] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
              >
                <StickyNote className="w-4 h-4" strokeWidth={2.3} />
              </button>
            );
          })}
      </div>

      {/* Subtle page badge */}
      <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-white/90 border border-[#EAE7F2] px-2.5 py-0.5 text-[12px] font-bold text-[#656077]">
        {pageNumber}
      </span>
    </div>
  );
}

export function PdfAnnotationViewer({
  file,
  signedUrl,
  zoom,
  onZoomChange,
  isFullscreen,
  onToggleFullscreen,
  getFreshFileUrl,
  onStatusMessage,
}: PdfAnnotationViewerProps) {
  const supabase = useMemo(() => {
    try {
      return createSupabaseClient();
    } catch {
      return null;
    }
  }, []);

  // PDF document state
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [originalBytes, setOriginalBytes] = useState<ArrayBuffer | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [retriedUrl, setRetriedUrl] = useState(false);

  // Annotation state + Undo/Redo history
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [undoStack, setUndoStack] = useState<PdfAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<PdfAnnotation[][]>([]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [annotationsTableMissing, setAnnotationsTableMissing] = useState(false);

  // Toolbar & tool state
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const [tool, setTool] = useState<ToolMode>("select");
  const [activeColor, setActiveColor] = useState<PdfAnnotationColor>("yellow");
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [exporting, setExporting] = useState(false);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [matchingPages, setMatchingPages] = useState<number[]>([]);
  const [pageTextCache, setPageTextCache] = useState<string[]>([]);

  // Active sticky note editor
  const [editingNote, setEditingNote] = useState<PdfAnnotation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  // Scroll & pinch-to-zoom refs
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  const registerPageRef = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) pageRefs.current.set(pageNumber, el);
      else pageRefs.current.delete(pageNumber);
    },
    []
  );

  // 1. Load PDF document via PDF.js & store original bytes for pdf-lib export
  useEffect(() => {
    if (!signedUrl) return;
    let cancelled = false;

    const load = async () => {
      setLoadingPdf(true);
      setPdfError(null);
      try {
        let response = await fetch(signedUrl);
        if (!response.ok && !retriedUrl) {
          const fresh = await getFreshFileUrl(file.storagePath);
          if (fresh) {
            setRetriedUrl(true);
            response = await fetch(fresh);
          }
        }
        if (!response.ok) {
          throw new Error("Unable to load PDF.");
        }

        const buffer = await response.arrayBuffer();
        if (cancelled) return;
        // Keep a separate copy so PDF.js worker transfer cannot detach it
        setOriginalBytes(buffer.slice(0));

        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
        const doc = await loadingTask.promise;

        if (cancelled) return;
        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setCurrentPage(1);

        // Build search text cache lazily in background
        const texts: string[] = [];
        for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
          const page = await doc.getPage(i);
          const content = await page.getTextContent();
          const str = content.items
            .map((it) => ("str" in it ? it.str : ""))
            .join(" ")
            .toLowerCase();
          texts.push(str);
        }
        if (!cancelled) setPageTextCache(texts);
      } catch {
        if (!cancelled) {
          setPdfError(
            "Could not render this PDF inline. Try Open Externally or Download."
          );
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [file.storagePath, signedUrl, getFreshFileUrl, retriedUrl]);

  // 2. Load saved annotations from Supabase `public.pdf_annotations`
  useEffect(() => {
    if (!supabase || !file.id) return;
    let cancelled = false;

    const loadAnnotations = async () => {
      const { data, error } = await supabase
        .from("pdf_annotations")
        .select(
          "id, file_id, page_number, annotation_type, color, data, comment, created_at, updated_at"
        )
        .eq("file_id", file.id)
        .order("created_at", { ascending: true });

      if (cancelled) return;
      if (error) {
        if (error.message.toLowerCase().includes("pdf_annotations")) {
          setAnnotationsTableMissing(true);
        }
        return;
      }

      setAnnotationsTableMissing(false);
      setAnnotations(
        (data ?? []).map((row) => ({
          id: row.id,
          fileId: row.file_id,
          pageNumber: row.page_number,
          type: row.annotation_type,
          color: row.color,
          data: (row.data ?? {}) as PdfAnnotationData,
          comment: row.comment ?? "",
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }))
      );
    };

    void loadAnnotations();
    return () => {
      cancelled = true;
    };
  }, [supabase, file.id]);

  // 3. In-PDF text search
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      setMatchingPages([]);
      return;
    }
    const hits: number[] = [];
    pageTextCache.forEach((txt, idx) => {
      if (txt.includes(q)) hits.push(idx + 1);
    });
    setMatchingPages(hits);
    if (hits.length > 0) {
      const target = pageRefs.current.get(hits[0]);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      setCurrentPage(hits[0]);
    }
  }, [searchQuery, pageTextCache]);

  const scrollToPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(pageCount || 1, pageNum));
    setCurrentPage(clamped);
    pageRefs.current
      .get(clamped)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Persist annotation mutations to Supabase
  const persistInsert = async (ann: PdfAnnotation) => {
    if (!supabase || annotationsTableMissing) return;
    setSaveState("saving");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("pdf_annotations").insert({
      id: ann.id,
      user_id: user.id,
      file_id: ann.fileId,
      page_number: ann.pageNumber,
      annotation_type: ann.type,
      color: ann.color,
      data: ann.data as unknown as Record<string, never>,
      comment: ann.comment,
    });
    setSaveState(error ? "error" : "saved");
  };

  const persistUpdate = async (ann: PdfAnnotation) => {
    if (!supabase || annotationsTableMissing) return;
    setSaveState("saving");
    const { error } = await supabase
      .from("pdf_annotations")
      .update({
        comment: ann.comment,
        color: ann.color,
        data: ann.data as unknown as Record<string, never>,
      })
      .eq("id", ann.id);
    setSaveState(error ? "error" : "saved");
  };

  const persistDelete = async (id: string) => {
    if (!supabase || annotationsTableMissing) return;
    setSaveState("saving");
    const { error } = await supabase
      .from("pdf_annotations")
      .delete()
      .eq("id", id);
    setSaveState(error ? "error" : "saved");
  };

  const pushHistory = (prev: PdfAnnotation[]) => {
    setUndoStack((s) => [...s.slice(-24), prev]);
    setRedoStack([]);
  };

  const handleAddAnnotation = (
    pageNumber: number,
    type: PdfAnnotationType,
    color: PdfAnnotationColor,
    data: PdfAnnotationData,
    comment = ""
  ) => {
    const now = new Date().toISOString();
    const created: PdfAnnotation = {
      id: generateTempId(),
      fileId: file.id,
      pageNumber,
      type,
      color,
      data,
      comment,
      createdAt: now,
      updatedAt: now,
    };

    pushHistory(annotations);
    setAnnotations((prev) => [...prev, created]);
    void persistInsert(created);

    if (type === "note") {
      setEditingNote(created);
      setNoteDraft("");
    }
  };

  const handleDeleteAnnotation = (id: string) => {
    pushHistory(annotations);
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    if (editingNote?.id === id) setEditingNote(null);
    void persistDelete(id);
  };

  const handleSaveNote = async () => {
    if (!editingNote) return;
    const updated: PdfAnnotation = {
      ...editingNote,
      comment: noteDraft.trim(),
      updatedAt: new Date().toISOString(),
    };
    pushHistory(annotations);
    setAnnotations((prev) =>
      prev.map((a) => (a.id === updated.id ? updated : a))
    );
    setEditingNote(null);
    await persistUpdate(updated);
  };

  const syncSnapshotToSupabase = async (
    current: PdfAnnotation[],
    target: PdfAnnotation[]
  ) => {
    const currentIds = new Set(current.map((a) => a.id));
    const targetIds = new Set(target.map((a) => a.id));
    for (const ann of current) {
      if (!targetIds.has(ann.id)) await persistDelete(ann.id);
    }
    for (const ann of target) {
      if (!currentIds.has(ann.id)) await persistInsert(ann);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, annotations]);
    setAnnotations(previous);
    void syncSnapshotToSupabase(annotations, previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, annotations]);
    setAnnotations(next);
    void syncSnapshotToSupabase(annotations, next);
  };

  // Export NEW annotated PDF using pdf-lib (never overwrites original)
  const handleExportAnnotatedPdf = async () => {
    if (!originalBytes) return;
    setExporting(true);
    onStatusMessage(null);
    try {
      const exportedBytes = await exportAnnotatedPdfBytes(
        originalBytes.slice(0),
        annotations
      );
      const outName = buildAnnotatedFileName(file.name);

      if (Capacitor.isNativePlatform()) {
        try {
          const base64Data = await uint8ToBase64(exportedBytes);
          await Filesystem.writeFile({
            path: `Bloom/${outName}`,
            data: base64Data,
            directory: Directory.Documents,
            recursive: true,
          });
          onStatusMessage(`Exported annotated PDF to Documents/Bloom/${outName}`);
          return;
        } catch {
          onStatusMessage("Could not save annotated PDF on device.");
          return;
        }
      }

      const blob = new Blob(
        [
          exportedBytes.buffer.slice(
            exportedBytes.byteOffset,
            exportedBytes.byteOffset + exportedBytes.byteLength
          ) as ArrayBuffer,
        ],
        { type: "application/pdf" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      onStatusMessage(`Exported ${outName}`);
    } catch {
      onStatusMessage("Could not export annotated PDF. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  // Pinch-to-zoom support on touch devices
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = zoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchStartDistRef.current;
      const nextZoom = Math.max(
        0.5,
        Math.min(2.5, Number((pinchStartZoomRef.current * ratio).toFixed(2)))
      );
      onZoomChange(nextZoom);
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const tools: Array<{ id: ToolMode; label: string; icon: React.ElementType }> = [
    { id: "select", label: "Pan", icon: MousePointer2 },
    { id: "highlight", label: "Highlight", icon: Highlighter },
    { id: "area_highlight", label: "Area", icon: Square },
    { id: "underline", label: "Underline", icon: Underline },
    { id: "strikethrough", label: "Strike", icon: Strikethrough },
    { id: "freehand", label: "Draw", icon: PenTool },
    { id: "note", label: "Note", icon: StickyNote },
    { id: "eraser", label: "Erase", icon: Eraser },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Collapsible Minimal Annotation Toolbar */}
      <div className="border-b border-[#EAE7F2] bg-white px-3 sm:px-5 py-2 space-y-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setToolbarOpen((v) => !v)}
              className="h-8 px-2.5 rounded-[10px] border border-[#EAE7F2] text-[13px] font-bold text-[#14121d] inline-flex items-center gap-1 hover:bg-[#F4F0FE] cursor-pointer"
            >
              {toolbarOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              Annotate
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search PDF"
              className={`h-8 w-8 rounded-[10px] border flex items-center justify-center cursor-pointer ${
                searchOpen
                  ? "bg-[#7547F5] border-[#7547F5] text-white"
                  : "border-[#EAE7F2] text-[#14121d] hover:bg-[#F4F0FE]"
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="h-8 w-8 rounded-[10px] border border-[#EAE7F2] text-[#14121d] hover:bg-[#F4F0FE] flex items-center justify-center cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Page Navigation */}
            {pageCount > 0 && (
              <div className="inline-flex items-center gap-1 rounded-[10px] border border-[#EAE7F2] px-1 h-8 text-[13px] font-bold text-[#14121d]">
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="p-0.5 disabled:opacity-35 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-1">
                  {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage + 1)}
                  disabled={currentPage >= pageCount}
                  className="p-0.5 disabled:opacity-35 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {saveState === "saving" && (
              <span className="text-[13px] font-semibold text-[#656077]">
                Saving...
              </span>
            )}
            {saveState === "saved" && (
              <span className="text-[13px] font-semibold text-[#5A8500]">
                Saved
              </span>
            )}
            {annotationsTableMissing && (
              <span className="text-[12px] font-semibold text-[#9F2912]">
                Run migration 0005 to save
              </span>
            )}

            <button
              type="button"
              onClick={handleExportAnnotatedPdf}
              disabled={exporting || !originalBytes}
              className="h-8 px-3 rounded-[10px] bg-[#7547F5] text-white text-[13px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Export Annotated</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        {searchOpen && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search text inside PDF..."
              className="flex-1 h-9 rounded-[10px] border border-[#EAE7F2] px-3 text-[15px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
            />
            {searchQuery.trim() && (
              <span className="text-[13px] font-bold text-[#656077] shrink-0">
                {matchingPages.length} page{matchingPages.length === 1 ? "" : "s"}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchOpen(false);
              }}
              aria-label="Close search"
              className="p-1.5 rounded-[8px] text-[#656077] hover:text-[#14121d] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Expanded Tools Row */}
        {toolbarOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#F4F2F8]">
            {/* Tool buttons */}
            <div className="flex items-center gap-1 flex-wrap">
              {tools.map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTool(item.id)}
                    title={item.label}
                    className={`h-8 px-2.5 rounded-[10px] border text-[13px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? "bg-[#7547F5] border-[#7547F5] text-white"
                        : "bg-white border-[#EAE7F2] text-[#14121d] hover:bg-[#F4F0FE]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span className="hidden md:inline">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo"
                title="Undo"
                className="h-8 w-8 rounded-[10px] border border-[#EAE7F2] text-[#14121d] flex items-center justify-center hover:bg-[#F4F0FE] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                title="Redo"
                className="h-8 w-8 rounded-[10px] border border-[#EAE7F2] text-[#14121d] flex items-center justify-center hover:bg-[#F4F0FE] disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Color Swatches + Drawing Thickness */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                {ANNOTATION_COLOR_KEYS.map((key) => {
                  const swatch = ANNOTATION_COLORS[key];
                  const selected = activeColor === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveColor(key)}
                      aria-label={`Color ${swatch.label}`}
                      title={swatch.label}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        selected
                          ? "border-[#14121d] scale-110"
                          : "border-transparent hover:scale-105"
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>

              {tool === "freehand" && (
                <div className="inline-flex items-center gap-1 rounded-[10px] border border-[#EAE7F2] px-1.5 h-8">
                  {STROKE_WIDTHS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setStrokeWidth(w)}
                      aria-label={`Thickness ${w}px`}
                      className={`w-6 h-6 rounded-[6px] flex items-center justify-center cursor-pointer ${
                        strokeWidth === w ? "bg-[#EFEAFA]" : "hover:bg-[#F8F7FC]"
                      }`}
                    >
                      <span
                        className="rounded-full bg-[#14121d] block"
                        style={{ width: w + 2, height: w + 2 }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Scrollable PDF Pages Area with Pinch-to-Zoom */}
      <div
        ref={scrollAreaRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-auto bg-[#F8F7FC] p-4 sm:p-6 scroll-smooth"
      >
        {loadingPdf ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-[#656077]">
            <Loader2 className="w-7 h-7 text-[#7547F5] animate-spin" />
            <p className="text-[18px] font-medium">Loading PDF editor...</p>
          </div>
        ) : pdfError ? (
          <div className="max-w-md mx-auto mt-10 rounded-[22px] border-2 border-[#FFD1C7] bg-white p-8 text-center space-y-4">
            <p className="text-[18px] font-medium text-[#14121d]">{pdfError}</p>
            <button
              type="button"
              onClick={() => {
                if (Capacitor.isNativePlatform()) {
                  void Browser.open({ url: signedUrl });
                } else {
                  window.open(signedUrl, "_blank", "noopener,noreferrer");
                }
              }}
              className="h-11 px-4 rounded-[14px] bg-[#FFD84D] text-[#14121d] text-[16px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Open / Download Original
            </button>
          </div>
        ) : (
          <div className="space-y-5 pb-10">
            {Array.from({ length: pageCount }, (_, idx) => {
              const pNum = idx + 1;
              return (
                <PdfPageSurface
                  key={`page-${pNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pNum}
                  zoom={zoom}
                  tool={tool}
                  activeColor={activeColor}
                  strokeWidth={strokeWidth}
                  annotations={annotations.filter((a) => a.pageNumber === pNum)}
                  onAddAnnotation={handleAddAnnotation}
                  onDeleteAnnotation={handleDeleteAnnotation}
                  onSelectNote={(note) => {
                    setEditingNote(note);
                    setNoteDraft(note.comment);
                  }}
                  registerPageRef={registerPageRef}
                  isSearchMatch={matchingPages.includes(pNum)}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Sticky Note / Comment Editor Sheet */}
      {editingNote && (
        <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pointer-events-none">
          <div className="pointer-events-auto w-full max-w-[420px] rounded-[20px] border-2 border-[#14121d] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[16px] font-bold text-[#14121d]">
                Sticky Note · Page {editingNote.pageNumber}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDeleteAnnotation(editingNote.id)}
                  aria-label="Delete note"
                  className="p-1.5 rounded-[8px] text-[#FF684A] hover:bg-[#FFF2EF] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  aria-label="Close note"
                  className="p-1.5 rounded-[8px] text-[#656077] hover:text-[#14121d] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              autoFocus
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Write a comment or note..."
              className="w-full rounded-[12px] border border-[#EAE7F2] px-3 py-2 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingNote(null)}
                className="h-9 px-3 rounded-[10px] border border-[#EAE7F2] text-[15px] font-bold text-[#656077] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNote}
                className="h-9 px-4 rounded-[10px] bg-[#7547F5] text-white text-[15px] font-bold cursor-pointer"
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
