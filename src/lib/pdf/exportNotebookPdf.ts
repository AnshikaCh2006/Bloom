import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import {
  migrateDrawingBlocksToPageStrokes,
  Notebook,
  NotebookPage,
  NoteStroke,
} from "@/types/notes";

// Standard A4 in PDF points (72 dpi)
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 46;
const MARGIN_TOP = 50;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_X * 2;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.08, 0.07, 0.11];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if ([r, g, b].some(Number.isNaN)) return [0.08, 0.07, 0.11];
  return [r, g, b];
}

interface TiptapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: TiptapNode[];
}

function collectPlainText(node: TiptapNode): string {
  if (typeof node.text === "string") return node.text;
  if (!Array.isArray(node.content)) return "";
  return node.content.map(collectPlainText).join("");
}

function wrapTextLines(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawPaperPattern(
  page: ReturnType<PDFDocument["addPage"]>,
  style: NotebookPage["paperStyle"]
) {
  page.drawRectangle({
    x: 0,
    y: 0,
    width: A4_WIDTH,
    height: A4_HEIGHT,
    color: rgb(1, 1, 1),
  });

  const lineColor = rgb(0.91, 0.89, 0.95);
  const dotColor = rgb(0.84, 0.82, 0.92);

  if (style === "ruled") {
    for (let y = A4_HEIGHT - 36; y >= 32; y -= 24) {
      page.drawLine({
        start: { x: 24, y },
        end: { x: A4_WIDTH - 24, y },
        thickness: 0.7,
        color: lineColor,
      });
    }
  } else if (style === "grid") {
    const step = 22;
    for (let x = step; x < A4_WIDTH; x += step) {
      page.drawLine({
        start: { x, y: 0 },
        end: { x, y: A4_HEIGHT },
        thickness: 0.6,
        color: lineColor,
      });
    }
    for (let y = step; y < A4_HEIGHT; y += step) {
      page.drawLine({
        start: { x: 0, y },
        end: { x: A4_WIDTH, y },
        thickness: 0.6,
        color: lineColor,
      });
    }
  } else if (style === "dotted") {
    const step = 20;
    for (let x = step; x < A4_WIDTH; x += step) {
      for (let y = step; y < A4_HEIGHT; y += step) {
        page.drawCircle({
          x,
          y,
          size: 0.9,
          color: dotColor,
        });
      }
    }
  }
}

function drawStrokesInBox(
  page: ReturnType<PDFDocument["addPage"]>,
  strokes: NoteStroke[],
  boxX: number,
  boxYTop: number,
  boxW: number,
  boxH: number
) {
  for (const stroke of strokes) {
    if (!Array.isArray(stroke.points) || stroke.points.length < 2) continue;
    const [r, g, b] = hexToRgb(stroke.color);
    const isHighlighter = stroke.tool === "highlighter";
    const thickness = Math.max(
      1,
      Math.min(18, isHighlighter ? stroke.width * 2.2 : stroke.width * 0.75)
    );
    const opacity = isHighlighter ? 0.34 : 0.95;

    for (let i = 1; i < stroke.points.length; i++) {
      const p0 = stroke.points[i - 1];
      const p1 = stroke.points[i];
      page.drawLine({
        start: {
          x: boxX + p0.x * boxW,
          y: boxYTop - p0.y * boxH,
        },
        end: {
          x: boxX + p1.x * boxW,
          y: boxYTop - p1.y * boxH,
        },
        thickness,
        color: rgb(r, g, b),
        opacity,
      });
    }
  }
}

async function tryEmbedImage(pdfDoc: PDFDocument, src: string) {
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (contentType.includes("png") || src.toLowerCase().includes(".png")) {
      return await pdfDoc.embedPng(bytes);
    }
    return await pdfDoc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/**
 * Exports an entire Bloom notebook as a multipage A4 PDF using `pdf-lib` (free, MIT).
 * Preserves paper patterns, typed content, embedded images, drawing blocks,
 * and full-page freehand/highlighter vector strokes.
 */
export async function exportNotebookToPdfBytes(
  notebook: Notebook,
  pages: NotebookPage[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(notebook.title);

  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const orderedPages = [...pages].sort((a, b) => a.pageOrder - b.pageOrder);

  for (let pIdx = 0; pIdx < orderedPages.length; pIdx++) {
    const pageData = orderedPages[pIdx];
    const pdfPage = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);

    // 1. Paper pattern background
    drawPaperPattern(pdfPage, pageData.paperStyle);

    // 2. Typed rich text content
    let cursorY = A4_HEIGHT - MARGIN_TOP;
    const rootDoc = pageData.richContent as TiptapNode | undefined;
    const blocks = Array.isArray(rootDoc?.content) ? rootDoc.content : [];

    for (const block of blocks) {
      if (cursorY < 70) break;

      if (block.type === "heading") {
        const level = Number(block.attrs?.level ?? 1);
        const fontSize = level === 1 ? 22 : level === 2 ? 17 : 14;
        const text = collectPlainText(block);
        const lines = wrapTextLines(text, boldFont, fontSize, CONTENT_WIDTH);
        for (const line of lines) {
          if (cursorY < 60) break;
          pdfPage.drawText(line, {
            x: MARGIN_X,
            y: cursorY - fontSize,
            size: fontSize,
            font: boldFont,
            color: rgb(0.08, 0.07, 0.11),
          });
          cursorY -= fontSize * 1.35;
        }
        cursorY -= 6;
      } else if (block.type === "paragraph") {
        const text = collectPlainText(block);
        if (!text.trim()) {
          cursorY -= 12;
          continue;
        }
        const fontSize = 11.5;
        const lines = wrapTextLines(text, regularFont, fontSize, CONTENT_WIDTH);
        for (const line of lines) {
          if (cursorY < 60) break;
          pdfPage.drawText(line, {
            x: MARGIN_X,
            y: cursorY - fontSize,
            size: fontSize,
            font: regularFont,
            color: rgb(0.08, 0.07, 0.11),
          });
          cursorY -= fontSize * 1.45;
        }
        cursorY -= 5;
      } else if (block.type === "bulletList" || block.type === "orderedList") {
        const items = Array.isArray(block.content) ? block.content : [];
        items.forEach((item, idx) => {
          if (cursorY < 60) return;
          const prefix = block.type === "orderedList" ? `${idx + 1}. ` : "• ";
          const text = collectPlainText(item);
          const fontSize = 11.5;
          const lines = wrapTextLines(
            `${prefix}${text}`,
            regularFont,
            fontSize,
            CONTENT_WIDTH - 14
          );
          for (const line of lines) {
            if (cursorY < 60) break;
            pdfPage.drawText(line, {
              x: MARGIN_X + 12,
              y: cursorY - fontSize,
              size: fontSize,
              font: regularFont,
              color: rgb(0.08, 0.07, 0.11),
            });
            cursorY -= fontSize * 1.42;
          }
        });
        cursorY -= 4;
      } else if (block.type === "taskList") {
        const items = Array.isArray(block.content) ? block.content : [];
        for (const item of items) {
          if (cursorY < 60) break;
          const checked = Boolean(item.attrs?.checked);
          const boxY = cursorY - 10;
          pdfPage.drawRectangle({
            x: MARGIN_X + 2,
            y: boxY,
            width: 9,
            height: 9,
            borderWidth: 1,
            borderColor: checked ? rgb(0.46, 0.28, 0.96) : rgb(0.55, 0.52, 0.62),
            color: checked ? rgb(0.46, 0.28, 0.96) : rgb(1, 1, 1),
          });
          const text = collectPlainText(item);
          const lines = wrapTextLines(text, regularFont, 11.5, CONTENT_WIDTH - 22);
          for (const line of lines) {
            if (cursorY < 60) break;
            pdfPage.drawText(line, {
              x: MARGIN_X + 18,
              y: cursorY - 11,
              size: 11.5,
              font: regularFont,
              color: checked ? rgb(0.55, 0.52, 0.62) : rgb(0.08, 0.07, 0.11),
            });
            cursorY -= 16;
          }
        }
        cursorY -= 4;
      } else if (block.type === "image" && typeof block.attrs?.src === "string") {
        const embedded = await tryEmbedImage(pdfDoc, block.attrs.src);
        if (embedded) {
          const maxImgH = Math.min(260, cursorY - 80);
          if (maxImgH > 40) {
            const scale = Math.min(
              CONTENT_WIDTH / embedded.width,
              maxImgH / embedded.height,
              1
            );
            const drawW = embedded.width * scale;
            const drawH = embedded.height * scale;
            pdfPage.drawImage(embedded, {
              x: MARGIN_X,
              y: cursorY - drawH,
              width: drawW,
              height: drawH,
            });
            cursorY -= drawH + 10;
          }
        }
      }
    }

    // 3. Single continuous page drawing layer (including any legacy non-empty sketch blocks
    //    migrated without rectangular borders or Sketch labels).
    const { drawings: pageStrokes } = migrateDrawingBlocksToPageStrokes(
      pageData.drawings,
      pageData.drawingBlocks
    );
    if (pageStrokes.length > 0) {
      drawStrokesInBox(
        pdfPage,
        pageStrokes,
        0,
        A4_HEIGHT,
        A4_WIDTH,
        A4_HEIGHT
      );
    }

    // 5. Minimal page number footer
    pdfPage.drawText(`${notebook.title} · Page ${pIdx + 1} of ${orderedPages.length}`, {
      x: MARGIN_X,
      y: 18,
      size: 8.5,
      font: regularFont,
      color: rgb(0.55, 0.52, 0.62),
    });
  }

  return pdfDoc.save();
}

export function buildNotebookPdfFileName(title: string): string {
  const safe = title
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${safe || "Bloom_Notebook"}.pdf`;
}
