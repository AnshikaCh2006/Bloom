import { PopColor } from "./bloom";

export type PaperStyle = "plain" | "ruled" | "grid" | "dotted";

export type NoteStrokeTool = "pen" | "highlighter";

export interface NoteStrokePoint {
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
}

export interface NoteStroke {
  id: string;
  tool: NoteStrokeTool;
  color: string; // Hex color
  width: number; // Base stroke width in px at 1x A4 width
  points: NoteStrokePoint[];
}

export interface DrawingBlock {
  id: string;
  label: string;
  height: number; // Expandable height in px
  collapsed: boolean;
  strokes: NoteStroke[];
}

export interface Notebook {
  id: string;
  userId: string;
  scope: "personal" | "client";
  clientId: string | null;
  title: string;
  coverColor: PopColor;
  isPinned: boolean;
  pageCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookPage {
  id: string;
  notebookId: string;
  userId: string;
  pageOrder: number;
  paperStyle: PaperStyle;
  richContent: Record<string, unknown>; // Tiptap JSON document
  drawings: NoteStroke[]; // Freehand strokes anywhere on page (including over text)
  drawingBlocks: DrawingBlock[]; // Separate expandable drawing blocks between sections
  version: number;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_RICH_CONTENT: Record<string, unknown> = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const PAPER_STYLE_OPTIONS: Array<{ value: PaperStyle; label: string }> = [
  { value: "plain", label: "Plain" },
  { value: "ruled", label: "Ruled" },
  { value: "grid", label: "Grid" },
  { value: "dotted", label: "Dotted" },
];

export const NOTE_INK_COLORS = [
  { label: "Ink", hex: "#14121d" },
  { label: "Purple", hex: "#7547F5" },
  { label: "Yellow", hex: "#FFD84D" },
  { label: "Orange", hex: "#FF684A" },
  { label: "Green", hex: "#B9E85B" },
  { label: "Pink", hex: "#FF85B3" },
];

/**
 * Migrates any legacy non-empty `DrawingBlock` entries into the single
 * continuous page drawing layer (`drawings`), discarding empty sketch boxes.
 * Preserves strokes proportionally within safe horizontal page margins.
 */
export function migrateDrawingBlocksToPageStrokes(
  existingDrawings: NoteStroke[] | null | undefined,
  drawingBlocks: DrawingBlock[] | null | undefined
): { drawings: NoteStroke[]; migrated: boolean } {
  const baseDrawings = Array.isArray(existingDrawings) ? existingDrawings : [];
  const blocks = Array.isArray(drawingBlocks) ? drawingBlocks : [];

  if (blocks.length === 0) {
    return { drawings: baseDrawings, migrated: false };
  }

  const nonEmptyBlocks = blocks
    .map((block) => ({
      block,
      validStrokes: Array.isArray(block?.strokes)
        ? block.strokes.filter(
            (s) => s && Array.isArray(s.points) && s.points.length >= 2
          )
        : [],
    }))
    .filter((entry) => entry.validStrokes.length > 0);

  if (nonEmptyBlocks.length === 0) {
    // Only empty sketch boxes existed — drop them cleanly
    return { drawings: baseDrawings, migrated: true };
  }

  // Place migrated block strokes vertically across the page without overlapping
  const totalHeight = nonEmptyBlocks.reduce(
    (sum, entry) => sum + Math.max(120, Math.min(480, entry.block.height || 200)),
    0
  );
  const gapPx = 24;
  const totalWithGaps = totalHeight + Math.max(0, nonEmptyBlocks.length - 1) * gapPx;
  // A4 reference height is 1123px; start below the typical top heading area (0.20)
  // unless total height requires more vertical space.
  const maxBandNorm = 0.86;
  const naturalBandNorm = Math.min(maxBandNorm, totalWithGaps / 1123);
  const startY = Math.max(0.08, Math.min(0.28, 1 - naturalBandNorm - 0.06));
  const scaleY = naturalBandNorm / Math.max(1, totalWithGaps);

  const marginLeft = 0.06;
  const contentWidth = 0.88;

  const migratedStrokes: NoteStroke[] = [];
  let cursorPx = 0;

  for (const { block, validStrokes } of nonEmptyBlocks) {
    const blockH = Math.max(120, Math.min(480, block.height || 200));
    const bandTop = startY + cursorPx * scaleY;
    const bandHeight = blockH * scaleY;

    for (const stroke of validStrokes) {
      migratedStrokes.push({
        ...stroke,
        points: stroke.points.map((p) => ({
          x: Math.max(0, Math.min(1, marginLeft + p.x * contentWidth)),
          y: Math.max(0, Math.min(1, bandTop + p.y * bandHeight)),
        })),
      });
    }

    cursorPx += blockH + gapPx;
  }

  return {
    drawings: [...baseDrawings, ...migratedStrokes],
    migrated: true,
  };
}
