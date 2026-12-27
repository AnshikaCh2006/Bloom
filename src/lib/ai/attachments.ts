export const MAX_ATTACHMENTS_PER_MESSAGE = 5;
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTRACTED_DOC_CHARS = 16_000;

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_DOC_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
]);

export const ALLOWED_ATTACHMENT_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.csv,.txt,image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain";

export function inferMimeType(fileName: string, rawMime?: string): string {
  if (rawMime && (ALLOWED_IMAGE_TYPES.has(rawMime) || ALLOWED_DOC_TYPES.has(rawMime))) {
    return rawMime;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt")) return "text/plain";
  return rawMime || "application/octet-stream";
}

export function isSupportedAttachmentMime(mime: string): boolean {
  return ALLOWED_IMAGE_TYPES.has(mime) || ALLOWED_DOC_TYPES.has(mime);
}

export function isImageMime(mime: string): boolean {
  return ALLOWED_IMAGE_TYPES.has(mime);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  size: number;
  base64Data?: string; // Present for inline device uploads
  extractedText?: string; // Optional client-extracted PDF text with [Page N] markers
  libraryFileId?: string; // Present when picked from private File Library
}
