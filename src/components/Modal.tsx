"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  fullScreenOnMobile?: boolean;
  maxWidthClass?: string;
  borderColor?: string;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  fullScreenOnMobile = false,
  maxWidthClass = "max-w-[560px]",
  borderColor = "#DDD3FC",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const handleNativeBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("bloom:native-back", handleNativeBack);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("bloom:native-back", handleNativeBack);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 ${
        fullScreenOnMobile ? "p-0 md:p-6" : "p-4 md:p-6"
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`relative bg-white w-full flex flex-col overflow-hidden border-2 ${maxWidthClass} ${
          fullScreenOnMobile
            ? "h-full rounded-none border-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:pt-0 md:pb-0 md:border-2 md:h-auto md:max-h-[90vh] md:rounded-[22px]"
            : "max-h-[90vh] rounded-[22px]"
        }`}
        style={{ borderColor }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-[#EAE7F2] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[28px] font-bold leading-tight text-[#14121d] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[16px] font-normal text-[#656077] mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex items-center justify-center w-9 h-9 rounded-[12px] border border-[#EAE7F2] text-[#656077] hover:text-[#14121d] hover:border-[#DDD3FC] transition-colors shrink-0"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={2} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
