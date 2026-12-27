"use client";

/**
 * Extracts text from a PDF file using the app's existing PDF.js (`pdfjs-dist`)
 * and local worker (`/pdf.worker.min.mjs`), preserving `[Page N]` markers.
 * Returns an empty string for scanned/image-only PDFs so the backend can
 * analyze them multimodally with Gemini.
 */
export async function extractPdfTextWithPages(
  bytes: ArrayBuffer,
  maxPages = 20
): Promise<string> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
    const doc = await loadingTask.promise;
    const total = Math.min(doc.numPages, maxPages);
    const pageTexts: string[] = [];

    for (let p = 1; p <= total; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const lines: string[] = [];
      for (const item of content.items) {
        if ("str" in item && typeof item.str === "string" && item.str.trim()) {
          lines.push(item.str);
        }
      }
      const joined = lines.join(" ").replace(/\s+/g, " ").trim();
      if (joined) {
        pageTexts.push(`[Page ${p}]\n${joined}`);
      }
    }

    if (doc.numPages > maxPages) {
      pageTexts.push(
        `[Note: Showing pages 1-${maxPages} of ${doc.numPages} for token efficiency.]`
      );
    }

    return pageTexts.join("\n\n");
  } catch {
    return "";
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("File read failed."));
    reader.readAsDataURL(file);
  });
}
