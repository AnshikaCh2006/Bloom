import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as XLSX from "xlsx";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";

export type ExportFormat = "docx" | "xlsx" | "pdf" | "txt";

function sanitizeFileBase(title: string): string {
  const safe = title
    .trim()
    .replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return safe || "Bloom_Document";
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function hasNonWinAnsiChars(text: string): boolean {
  // Detect characters outside Latin-1 / WinAnsi (e.g., Hindi Devanagari, emojis, CJK)
  return /[^\x00-\xFF]/.test(text);
}

/**
 * Triggers a cross-platform download on desktop, mobile web, and Capacitor Android.
 */
export async function saveExportedBlob(
  blob: Blob,
  fileName: string
): Promise<{ savedToDevice: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const base64Data = uint8ToBase64(bytes);
    await Filesystem.writeFile({
      path: `Bloom/${fileName}`,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });
    return {
      savedToDevice: true,
      message: `Saved to Documents/Bloom/${fileName}`,
    };
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { savedToDevice: true, message: `Downloaded ${fileName}` };
}

/**
 * Generates a real Word `.docx` Blob with full Unicode (including Hindi) support.
 */
export async function buildDocxBlob(
  title: string,
  markdown: string
): Promise<Blob> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 200 },
    }),
  ];

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Table block
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const parseCells = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseCells(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(parseCells(lines[i]));
        i += 1;
      }

      const tableRows = [
        new TableRow({
          children: headers.map(
            (h) =>
              new TableCell({
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: h, bold: true })],
                  }),
                ],
              })
          ),
        }),
        ...bodyRows.map(
          (row) =>
            new TableRow({
              children: headers.map(
                (_, colIdx) =>
                  new TableCell({
                    children: [new Paragraph({ text: row[colIdx] ?? "" })],
                  })
              ),
            })
        ),
      ];

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows,
        })
      );
      children.push(new Paragraph({ text: "" }));
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      children.push(
        new Paragraph({
          text: headingMatch[2],
          heading:
            level === 1
              ? HeadingLevel.HEADING_1
              : level === 2
                ? HeadingLevel.HEADING_2
                : HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
        })
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      children.push(
        new Paragraph({
          text: trimmed.replace(/^[-*•]\s+/, ""),
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
      i += 1;
      continue;
    }

    children.push(
      new Paragraph({
        text: trimmed.replace(/\*\*([^*]+)\*\*/g, "$1"),
        alignment: AlignmentType.LEFT,
        spacing: { after: 100 },
      })
    );
    i += 1;
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  return Packer.toBlob(doc);
}

/**
 * Generates a real Excel `.xlsx` Blob using SheetJS (extracts Markdown tables if
 * present, otherwise exports line-by-line structured rows).
 */
export function buildXlsxBlob(title: string, markdown: string): Blob {
  const wb = XLSX.utils.book_new();
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const tables: string[][][] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const parseCells = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const rows: string[][] = [parseCells(line)];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(parseCells(lines[i]));
        i += 1;
      }
      tables.push(rows);
      continue;
    }
    i += 1;
  }

  if (tables.length > 0) {
    tables.forEach((rows, idx) => {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, `Sheet ${idx + 1}`);
    });
  } else {
    const contentRows = [
      [title],
      [""],
      ...lines.filter((l) => l.trim()).map((l) => [l.trim()]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(contentRows);
    ws["!cols"] = [{ wch: 90 }];
    XLSX.utils.book_append_sheet(wb, ws, "Document");
  }

  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  return new Blob([out], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/**
 * Generates a PDF Blob using `pdf-lib` for WinAnsi/Latin text.
 * If Unicode/Hindi text is detected (which StandardFonts cannot encode natively),
 * opens a clean browser Print-to-PDF view preserving full Devanagari/Unicode glyphs.
 */
export async function exportDocumentAsPdf(
  title: string,
  markdown: string
): Promise<{ savedToDevice: boolean; message: string }> {
  const combined = `${title}\n${markdown}`;
  if (hasNonWinAnsiChars(combined) && !Capacitor.isNativePlatform()) {
    const escaped = combined
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br/>");
    const win = window.open("", "_blank", "width=820,height=960");
    if (win) {
      win.document.write(
        `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:system-ui,'Noto Sans Devanagari',sans-serif;max-width:740px;margin:40px auto;line-height:1.65;color:#14121d;padding:0 24px;}h1{margin-bottom:16px;}</style></head><body><h1>${title}</h1><div>${escaped}</div><script>window.print();</script></body></html>`
      );
      win.document.close();
      return {
        savedToDevice: true,
        message: "Opened Unicode-safe Print/Save as PDF dialog.",
      };
    }
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const sanitizeForStandardFont = (t: string) =>
    t.replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 48;
  const maxW = pageW - margin * 2;
  let page = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  page.drawText(sanitizeForStandardFont(title), {
    x: margin,
    y: y - 18,
    size: 18,
    font: bold,
    color: rgb(0.08, 0.07, 0.11),
  });
  y -= 34;

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const clean = sanitizeForStandardFont(rawLine.trim());
    if (!clean) {
      y -= 10;
      continue;
    }
    const isHeading = /^#{1,3}\s+/.test(clean);
    const text = clean.replace(/^#{1,3}\s+/, "");
    const font = isHeading ? bold : regular;
    const size = isHeading ? 13 : 11;

    const words = text.split(/\s+/);
    let current = words[0] ?? "";
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, size) <= maxW) {
        current = candidate;
      } else {
        if (y < margin + 16) {
          page = pdfDoc.addPage([pageW, pageH]);
          y = pageH - margin;
        }
        page.drawText(current, { x: margin, y: y - size, size, font, color: rgb(0.08, 0.07, 0.11) });
        y -= size * 1.45;
        current = words[i];
      }
    }
    if (y < margin + 16) {
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
    }
    page.drawText(current, { x: margin, y: y - size, size, font, color: rgb(0.08, 0.07, 0.11) });
    y -= size * (isHeading ? 1.7 : 1.45);
  }

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  return saveExportedBlob(blob, `${sanitizeFileBase(title)}.pdf`);
}

export async function exportDocument(
  format: ExportFormat,
  title: string,
  markdown: string
): Promise<{ savedToDevice: boolean; message: string; blob?: Blob; fileName: string }> {
  const base = sanitizeFileBase(title);
  if (format === "pdf") {
    const res = await exportDocumentAsPdf(title, markdown);
    return { ...res, fileName: `${base}.pdf` };
  }
  if (format === "docx") {
    const blob = await buildDocxBlob(title, markdown);
    const res = await saveExportedBlob(blob, `${base}.docx`);
    return { ...res, blob, fileName: `${base}.docx` };
  }
  if (format === "xlsx") {
    const blob = buildXlsxBlob(title, markdown);
    const res = await saveExportedBlob(blob, `${base}.xlsx`);
    return { ...res, blob, fileName: `${base}.xlsx` };
  }
  const blob = new Blob([`${title}\n\n${markdown}`], {
    type: "text/plain;charset=utf-8",
  });
  const res = await saveExportedBlob(blob, `${base}.txt`);
  return { ...res, blob, fileName: `${base}.txt` };
}
