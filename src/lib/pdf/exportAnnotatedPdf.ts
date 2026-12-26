import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import {
  ANNOTATION_COLORS,
  PdfAnnotation,
} from "@/types/pdfAnnotations";

/**
 * Generates a NEW annotated PDF using `pdf-lib` (free, open-source).
 * Never overwrites or mutates the original uploaded document.
 */
export async function exportAnnotatedPdfBytes(
  originalPdfBytes: ArrayBuffer,
  annotations: PdfAnnotation[]
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalPdfBytes, {
    ignoreEncryption: true,
  });
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();

  for (const annotation of annotations) {
    const pageIndex = annotation.pageNumber - 1;
    if (pageIndex < 0 || pageIndex >= pages.length) continue;

    const page = pages[pageIndex];
    const { width, height } = page.getSize();
    const colorDef = ANNOTATION_COLORS[annotation.color] ?? ANNOTATION_COLORS.yellow;
    const drawColor = rgb(colorDef.rgb[0], colorDef.rgb[1], colorDef.rgb[2]);

    // Convert normalized top-left coordinates (0..1) into PDF bottom-left coordinates
    const toPdfX = (nx: number) => nx * width;
    const toPdfY = (ny: number) => height - ny * height;

    if (
      (annotation.type === "highlight" || annotation.type === "area_highlight") &&
      Array.isArray(annotation.data.rects)
    ) {
      for (const rect of annotation.data.rects) {
        page.drawRectangle({
          x: toPdfX(rect.x),
          y: toPdfY(rect.y + rect.height),
          width: Math.max(1, rect.width * width),
          height: Math.max(1, rect.height * height),
          color: drawColor,
          opacity: annotation.type === "area_highlight" ? 0.3 : 0.36,
          borderColor:
            annotation.type === "area_highlight" ? drawColor : undefined,
          borderWidth: annotation.type === "area_highlight" ? 1 : 0,
        });
      }
    } else if (
      annotation.type === "underline" &&
      Array.isArray(annotation.data.rects)
    ) {
      for (const rect of annotation.data.rects) {
        const yLine = toPdfY(rect.y + rect.height);
        page.drawLine({
          start: { x: toPdfX(rect.x), y: yLine },
          end: { x: toPdfX(rect.x + rect.width), y: yLine },
          thickness: 2,
          color: drawColor,
          opacity: 0.95,
        });
      }
    } else if (
      annotation.type === "strikethrough" &&
      Array.isArray(annotation.data.rects)
    ) {
      for (const rect of annotation.data.rects) {
        const yMid = toPdfY(rect.y + rect.height * 0.5);
        page.drawLine({
          start: { x: toPdfX(rect.x), y: yMid },
          end: { x: toPdfX(rect.x + rect.width), y: yMid },
          thickness: 2,
          color: drawColor,
          opacity: 0.95,
        });
      }
    } else if (
      annotation.type === "freehand" &&
      Array.isArray(annotation.data.points) &&
      annotation.data.points.length >= 2
    ) {
      const pts = annotation.data.points;
      const thickness = Math.max(1, Math.min(12, annotation.data.strokeWidth ?? 3));
      for (let i = 1; i < pts.length; i++) {
        page.drawLine({
          start: { x: toPdfX(pts[i - 1].x), y: toPdfY(pts[i - 1].y) },
          end: { x: toPdfX(pts[i].x), y: toPdfY(pts[i].y) },
          thickness,
          color: drawColor,
          opacity: 0.92,
        });
      }
    } else if (
      annotation.type === "note" &&
      typeof annotation.data.x === "number" &&
      typeof annotation.data.y === "number"
    ) {
      const anchorX = toPdfX(annotation.data.x);
      const anchorY = toPdfY(annotation.data.y);
      const boxSize = 18;

      page.drawRectangle({
        x: Math.max(2, Math.min(width - boxSize - 2, anchorX - boxSize / 2)),
        y: Math.max(2, Math.min(height - boxSize - 2, anchorY - boxSize / 2)),
        width: boxSize,
        height: boxSize,
        color: drawColor,
        borderColor: rgb(0.08, 0.07, 0.11),
        borderWidth: 0.8,
      });

      page.drawText("N", {
        x: Math.max(5, Math.min(width - 14, anchorX - 4)),
        y: Math.max(6, Math.min(height - 14, anchorY - 4)),
        size: 10,
        font,
        color:
          annotation.color === "purple" || annotation.color === "orange"
            ? rgb(1, 1, 1)
            : rgb(0.08, 0.07, 0.11),
      });

      const commentText = annotation.comment.trim();
      if (commentText) {
        const snippet =
          commentText.length > 90
            ? `${commentText.slice(0, 87)}...`
            : commentText;
        const labelX = Math.max(
          4,
          Math.min(width - 180, anchorX + boxSize * 0.7)
        );
        const labelY = Math.max(10, Math.min(height - 20, anchorY - 4));
        page.drawRectangle({
          x: labelX - 3,
          y: labelY - 4,
          width: Math.min(176, snippet.length * 4.5 + 10),
          height: 15,
          color: rgb(1, 0.99, 0.92),
          borderColor: drawColor,
          borderWidth: 0.6,
          opacity: 0.95,
        });
        page.drawText(snippet, {
          x: labelX,
          y: labelY,
          size: 7.5,
          font,
          color: rgb(0.08, 0.07, 0.11),
        });
      }
    }
  }

  return pdfDoc.save();
}

export function buildAnnotatedFileName(originalName: string): string {
  const withoutExt = originalName.replace(/\.pdf$/i, "");
  return `${withoutExt}_annotated.pdf`;
}
