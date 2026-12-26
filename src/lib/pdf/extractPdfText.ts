/**
 * Extracts text from a PDF file in the browser using PDF.js (`pdfjs-dist`).
 * Returns an empty string for scanned/image-only PDFs so the server endpoint
 * can fall back to sending the PDF directly to Gemini.
 */
export async function extractTextFromPdfFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (typeof window === "undefined") {
    return "";
  }

  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const totalPages = Math.min(pdf.numPages, 40);
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      if (pageText) {
        pages.push(`--- Page ${pageNum} ---\n${pageText}`);
      }

      if (onProgress) {
        onProgress(Math.round((pageNum / totalPages) * 100));
      }
    }

    return pages.join("\n\n").trim();
  } catch {
    // Allow server endpoint to fall back to Gemini PDF document extraction
    return "";
  }
}
