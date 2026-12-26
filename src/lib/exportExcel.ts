import * as XLSX from "xlsx";
import { ContentEntry, ContentType } from "@/types/bloom";

const TYPE_CELL_COLORS: Record<ContentType, { fill: string; font: string }> = {
  "Single Post": { fill: "FFD84D", font: "14121D" },
  Carousel: { fill: "FF85B3", font: "14121D" },
  Reel: { fill: "7547F5", font: "FFFFFF" },
};

function getDayName(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return "";
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", { weekday: "long" });
}

function sanitizePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Exports the selected client's displayed month to Excel using SheetJS (`xlsx`).
 * Filename format: ClientName_ContentCalendar_Month_Year.xlsx
 */
export function exportCalendarToExcel(
  entries: ContentEntry[],
  clientName: string,
  monthLabel: string
) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const headers = [
    "Date",
    "Day",
    "Content Type",
    "Content Idea",
    "Content Description",
  ];

  const dataRows =
    sorted.length > 0
      ? sorted.map((entry) => [
          entry.date,
          getDayName(entry.date),
          entry.contentType,
          entry.idea,
          entry.description,
        ])
      : [["", "", "", "No content entries scheduled for this month", ""]];

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);

  // Readable column widths
  worksheet["!cols"] = [
    { wch: 14 }, // Date
    { wch: 14 }, // Day
    { wch: 16 }, // Content Type
    { wch: 32 }, // Content Idea
    { wch: 56 }, // Content Description
  ];

  // Comfortable row heights (taller header row)
  worksheet["!rows"] = [
    { hpt: 28 },
    ...dataRows.map((row) => ({
      hpt: Math.max(22, Math.min(96, 18 + Math.ceil((row[4]?.length ?? 0) / 55) * 14)),
    })),
  ];

  // Enable Excel filter dropdowns across the header row
  const lastRowNumber = dataRows.length + 1;
  worksheet["!autofilter"] = { ref: `A1:E${lastRowNumber}` };

  // Attach style metadata for bold headers & content-type colors
  // (Rendered by SheetJS-style-aware readers / Excel style extensions)
  for (let colIdx = 0; colIdx < headers.length; colIdx++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: colIdx });
    if (worksheet[cellRef]) {
      worksheet[cellRef].s = {
        font: { bold: true, color: { rgb: "14121D" }, sz: 12 },
        fill: { patternType: "solid", fgColor: { rgb: "EFEAFA" } },
        alignment: { vertical: "center", horizontal: "left" },
      };
    }
  }

  sorted.forEach((entry, rowOffset) => {
    const colors = TYPE_CELL_COLORS[entry.contentType];
    const typeCellRef = XLSX.utils.encode_cell({ r: rowOffset + 1, c: 2 });
    if (worksheet[typeCellRef]) {
      worksheet[typeCellRef].s = {
        font: { bold: true, color: { rgb: colors.font } },
        fill: { patternType: "solid", fgColor: { rgb: colors.fill } },
        alignment: { vertical: "center", horizontal: "center" },
      };
    }
  });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Content Calendar");

  // Format: ClientName_ContentCalendar_Month_Year.xlsx
  const [monthPart = "Month", yearPart = String(new Date().getFullYear())] =
    monthLabel.trim().split(/\s+/);
  const safeClient = sanitizePart(clientName) || "Client";
  const safeMonth = sanitizePart(monthPart) || "Month";
  const safeYear = sanitizePart(yearPart) || "Year";

  XLSX.writeFile(
    workbook,
    `${safeClient}_ContentCalendar_${safeMonth}_${safeYear}.xlsx`,
    { cellStyles: true }
  );
}
