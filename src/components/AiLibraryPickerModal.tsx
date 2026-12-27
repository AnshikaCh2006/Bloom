"use client";

import React, { useMemo, useState } from "react";
import { FileText, Image as ImageIcon, Search, Sheet } from "lucide-react";
import { Modal } from "./Modal";
import { useBloom } from "@/context/BloomContext";
import {
  formatBytes,
  inferMimeType,
  isImageMime,
  isSupportedAttachmentMime,
} from "@/lib/ai/attachments";

export interface LibraryPickedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

interface AiLibraryPickerModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string | null;
  onSelect: (file: LibraryPickedFile) => void;
}

export function AiLibraryPickerModal({
  open,
  onClose,
  clientId,
  onSelect,
}: AiLibraryPickerModalProps) {
  const { state } = useBloom();
  const [query, setQuery] = useState("");

  const availableFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.files
      .filter((f) => {
        if (clientId && f.clientId !== clientId) return false;
        const mime = inferMimeType(f.name, f.mimeType);
        if (!isSupportedAttachmentMime(mime)) return false;
        if (q && !f.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: inferMimeType(f.name, f.mimeType),
        size: f.size,
      }));
  }, [state.files, clientId, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Choose from File Library"
      subtitle="Supported: JPG, PNG, WEBP, PDF, DOCX, XLSX, CSV, TXT"
      maxWidthClass="max-w-[520px]"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[#9892AC] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files..."
            className="w-full h-11 rounded-[12px] border border-[#EAE7F2] pl-10 pr-3 text-[16px] font-medium text-[#14121d] focus:border-[#7547F5] focus:outline-none"
          />
        </div>

        {availableFiles.length === 0 ? (
          <div className="py-10 text-center text-[#656077] text-[16px]">
            No compatible files found in {clientId ? "this client's" : "your"} File Library.
          </div>
        ) : (
          <ul className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
            {availableFiles.map((file) => {
              const isImg = isImageMime(file.mimeType);
              const isSheet =
                file.mimeType.includes("sheet") || file.mimeType === "text/csv";
              return (
                <li key={file.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(file);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 rounded-[12px] border border-[#EAE7F2] bg-white px-3.5 py-2.5 text-left hover:border-[#DDD3FC] hover:bg-[#FAF9FE] cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-[10px] bg-[#F4F0FE] text-[#7547F5] flex items-center justify-center shrink-0">
                      {isImg ? (
                        <ImageIcon className="w-4 h-4" />
                      ) : isSheet ? (
                        <Sheet className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-bold text-[#14121d] truncate">
                        {file.name}
                      </p>
                      <p className="text-[13px] font-medium text-[#656077]">
                        {formatBytes(file.size)}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
