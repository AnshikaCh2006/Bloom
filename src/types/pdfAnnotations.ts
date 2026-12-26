export type PdfAnnotationType =
  | "highlight"
  | "underline"
  | "strikethrough"
  | "area_highlight"
  | "freehand"
  | "note";

export type PdfAnnotationColor =
  | "yellow"
  | "pink"
  | "purple"
  | "green"
  | "orange";

export interface NormalizedRect {
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to page height (top-left origin)
  width: number; // 0..1
  height: number; // 0..1
}

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface PdfAnnotationData {
  rects?: NormalizedRect[]; // highlight, underline, strikethrough, area_highlight
  points?: NormalizedPoint[]; // freehand
  strokeWidth?: number; // freehand thickness in px at 1x scale
  x?: number; // note anchor X (0..1)
  y?: number; // note anchor Y (0..1)
  text?: string; // optional selected text snippet
}

export interface PdfAnnotation {
  id: string;
  fileId: string;
  pageNumber: number;
  type: PdfAnnotationType;
  color: PdfAnnotationColor;
  data: PdfAnnotationData;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export const ANNOTATION_COLORS: Record<
  PdfAnnotationColor,
  {
    label: string;
    hex: string;
    rgbaHighlight: string;
    rgb: [number, number, number]; // 0..1 for pdf-lib
    textOnSolid: string;
  }
> = {
  yellow: {
    label: "Yellow",
    hex: "#FFD84D",
    rgbaHighlight: "rgba(255, 216, 77, 0.38)",
    rgb: [1, 0.847, 0.302],
    textOnSolid: "#14121d",
  },
  pink: {
    label: "Pink",
    hex: "#FF85B3",
    rgbaHighlight: "rgba(255, 133, 179, 0.36)",
    rgb: [1, 0.522, 0.702],
    textOnSolid: "#14121d",
  },
  purple: {
    label: "Purple",
    hex: "#7547F5",
    rgbaHighlight: "rgba(117, 71, 245, 0.28)",
    rgb: [0.459, 0.278, 0.961],
    textOnSolid: "#FFFFFF",
  },
  green: {
    label: "Green",
    hex: "#B9E85B",
    rgbaHighlight: "rgba(185, 232, 91, 0.4)",
    rgb: [0.725, 0.91, 0.357],
    textOnSolid: "#14121d",
  },
  orange: {
    label: "Orange",
    hex: "#FF684A",
    rgbaHighlight: "rgba(255, 104, 74, 0.34)",
    rgb: [1, 0.408, 0.29],
    textOnSolid: "#FFFFFF",
  },
};

export const ANNOTATION_COLOR_KEYS: PdfAnnotationColor[] = [
  "yellow",
  "pink",
  "purple",
  "green",
  "orange",
];
