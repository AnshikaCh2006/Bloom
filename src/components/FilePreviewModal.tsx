"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Directory, Filesystem } from "@capacitor/filesystem";
import {
  Download,
  ExternalLink,
  File as FileIcon,
  FileSpreadsheet,
  FileText,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { LibraryFile } from "@/types/bloom";
import { formatBytes } from "@/lib/constants";
import { PdfAnnotationViewer } from "./PdfAnnotationViewer";

interface FilePreviewModalProps {
  file: LibraryFile | null;
  onClose: () => void;
  getFreshFileUrl: (storagePath: string) => Promise<string | null>;
}

function isPdfFile(file: LibraryFile): boolean {
  return (
    file.mimeType === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

function isImageFile(file: LibraryFile): boolean {
  return file.mimeType.startsWith("image/");
}

function isVideoFile(file: LibraryFile): boolean {
  return file.mimeType.startsWith("video/");
}

function isSpreadsheetFile(file: LibraryFile): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.mimeType.includes("spreadsheet") ||
    file.mimeType.includes("excel") ||
    lower.endsWith(".xlsx") ||
    lower.endsWith(".xls") ||
    lower.endsWith(".csv")
  );
}

function isWordFile(file: LibraryFile): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.mimeType.includes("word") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".doc")
  );
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string") {
        const commaIndex = result.indexOf(",");
        resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
      } else {
        reject(new Error("Could not encode file."));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("File read failed."));
    reader.readAsDataURL(blob);
  });
}

export function FilePreviewModal({
  file,
  onClose,
  getFreshFileUrl,
}: FilePreviewModalProps) {
  const [signedUrl, setSignedUrl] = useState<string>("");
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mediaRetried, setMediaRetried] = useState(false);

  const fetchFreshUrl = useCallback(async () => {
    if (!file) return null;
    const fresh = await getFreshFileUrl(file.storagePath);
    if (fresh) {
      setSignedUrl(fresh);
    }
    return fresh;
  }, [file, getFreshFileUrl]);

  useEffect(() => {
    if (!file) {
      setSignedUrl("");
      setStatusMessage(null);
      setZoom(1);
      setIsFullscreen(false);
      setMediaRetried(false);
      return;
    }

    setZoom(1);
    setStatusMessage(null);
    setMediaRetried(false);
    setSignedUrl(file.signedUrl || "");
    void fetchFreshUrl();
  }, [file, fetchFreshUrl]);

  useEffect(() => {
    if (!file) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleNativeBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("bloom:native-back", handleNativeBack);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("bloom:native-back", handleNativeBack);
    };
  }, [file, onClose]);

  if (!file) return null;

  const isPdf = isPdfFile(file);
  const isImage = isImageFile(file);
  const isVideo = isVideoFile(file);
  const isSpreadsheet = isSpreadsheetFile(file);
  const isWord = isWordFile(file);
  const showZoom = isPdf || isImage;

  const handleOpenExternal = async () => {
    setStatusMessage(null);
    const url = (await fetchFreshUrl()) || signedUrl;
    if (!url) {
      setStatusMessage("Unable to create a secure link for this file.");
      return;
    }
    if (Capacitor.isNativePlatform()) {
      try {
        await Browser.open({ url });
        return;
      } catch {
        // Fallback below
      }
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleDownload = async () => {
    setStatusMessage(null);
    setDownloading(true);
    try {
      const url = (await fetchFreshUrl()) || signedUrl;
      if (!url) {
        setStatusMessage("Unable to generate download link. Please try again.");
        return;
      }

      if (Capacitor.isNativePlatform()) {
        try {
          const response = await fetch(url);
          if (!response.ok) throw new Error("Download failed.");
          const blob = await response.blob();
          const base64Data = await blobToBase64(blob);
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
          await Filesystem.writeFile({
            path: `Bloom/${safeName}`,
            data: base64Data,
            directory: Directory.Documents,
            recursive: true,
          });
          setStatusMessage(`Saved to Documents/Bloom/${safeName}`);
          return;
        } catch {
          await Browser.open({ url });
          setStatusMessage("Opened download in your device browser.");
          return;
        }
      }

      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloading(false);
    }
  };

  const handleMediaError = async () => {
    if (mediaRetried) return;
    setMediaRetried(true);
    const fresh = await fetchFreshUrl();
    if (!fresh) {
      setStatusMessage("Signed URL expired. Please close and reopen this file.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.name}`}
    >
      {/* Top Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-[#EAE7F2] bg-white shrink-0">
        <div className="min-w-0 flex-1">
          <h2 className="text-[19px] sm:text-[22px] font-bold text-[#14121d] leading-tight truncate">
            {file.name}
          </h2>
          <p className="text-[13px] sm:text-[14px] font-medium text-[#656077] leading-tight">
            {formatBytes(file.size)}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showZoom && (
            <div className="hidden sm:inline-flex items-center gap-1 rounded-[12px] border border-[#EAE7F2] p-0.5 mr-1">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
                aria-label="Zoom out"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" strokeWidth={2} />
              </button>
              <span className="min-w-[44px] text-center text-[14px] font-bold text-[#14121d]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
                }
                aria-label="Zoom in"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#656077] hover:text-[#14121d] hover:bg-[#F4F0FE] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenExternal}
            title="Open externally"
            className="h-9 px-3 rounded-[10px] border border-[#DDD3FC] bg-white text-[#14121d] text-[15px] font-bold inline-flex items-center gap-1.5 hover:bg-[#F4F0FE] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" strokeWidth={2} />
            <span className="hidden md:inline">Open Externally</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            title={isPdf ? "Download original PDF" : "Download file"}
            className="h-9 px-3 rounded-[10px] bg-[#FFD84D] text-[#14121d] text-[15px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
            ) : (
              <Download className="w-4 h-4" strokeWidth={2.2} />
            )}
            <span className="hidden md:inline">
              {isPdf ? "Original PDF" : "Download"}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] text-[#656077] hover:text-[#14121d] hover:border-[#DDD3FC] flex items-center justify-center cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {statusMessage && (
        <div className="px-4 sm:px-6 py-2 border-b border-[#DCF0B4] bg-[#F6FCEE] text-[15px] font-semibold text-[#14121d] flex items-center justify-between gap-2 shrink-0">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="underline text-[14px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Body */}
      {isPdf ? (
        <PdfAnnotationViewer
          file={file}
          signedUrl={signedUrl}
          zoom={zoom}
          onZoomChange={setZoom}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((v) => !v)}
          getFreshFileUrl={getFreshFileUrl}
          onStatusMessage={setStatusMessage}
        />
      ) : (
        <div className="flex-1 overflow-auto bg-[#F8F7FC] p-4 sm:p-6">
          {isImage && signedUrl ? (
            <div className="min-h-full flex items-center justify-center">
              <img
                src={signedUrl}
                alt={file.name}
                onError={handleMediaError}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: "center center",
                }}
                className="max-w-full max-h-[82vh] w-auto object-contain rounded-[14px] border border-[#EAE7F2] bg-white transition-transform duration-150"
              />
            </div>
          ) : isVideo && signedUrl ? (
            <div className="min-h-full flex items-center justify-center">
              <video
                src={signedUrl}
                controls
                playsInline
                onError={handleMediaError}
                className="max-w-full max-h-[80vh] rounded-[16px] border border-[#EAE7F2] bg-black"
              />
            </div>
          ) : (
            <div className="max-w-md mx-auto mt-10 rounded-[22px] border-2 border-[#DDD3FC] bg-white p-8 text-center space-y-5">
              {isSpreadsheet ? (
                <FileSpreadsheet className="w-12 h-12 text-[#5A8500] mx-auto" strokeWidth={1.8} />
              ) : isWord ? (
                <FileText className="w-12 h-12 text-[#7547F5] mx-auto" strokeWidth={1.8} />
              ) : (
                <FileIcon className="w-12 h-12 text-[#656077] mx-auto" strokeWidth={1.8} />
              )}
              <div className="space-y-1">
                <h3 className="text-[22px] font-bold text-[#14121d] break-words">
                  {file.name}
                </h3>
                <p className="text-[17px] text-[#656077]">
                  {isWord || isSpreadsheet
                    ? "Open this document in another app or download it to view."
                    : "Inline preview is not available for this file type."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="h-11 px-5 rounded-[14px] bg-[#7547F5] text-white text-[17px] font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open With
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="h-11 px-5 rounded-[14px] bg-[#FFD84D] text-[#14121d] text-[17px] font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  Download
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Bottom Zoom Bar */}
      {showZoom && (
        <div className="sm:hidden flex items-center justify-center gap-3 py-2 px-4 border-t border-[#EAE7F2] bg-white shrink-0">
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
            }
            aria-label="Zoom out"
            className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] flex items-center justify-center text-[#14121d] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" strokeWidth={2.2} />
          </button>
          <span className="min-w-[50px] text-center text-[15px] font-bold text-[#14121d]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))
            }
            aria-label="Zoom in"
            className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] flex items-center justify-center text-[#14121d] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset zoom"
            className="w-9 h-9 rounded-[10px] border border-[#EAE7F2] flex items-center justify-center text-[#656077] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      )}
    </div>
  );
}
