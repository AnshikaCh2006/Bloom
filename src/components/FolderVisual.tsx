"use client";

import React from "react";
import { PopColor } from "@/types/bloom";
import { POP_COLORS } from "@/lib/constants";

interface FolderVisualProps {
  color: PopColor;
  logo?: string;
  logoAlt?: string;
  label?: string;
  meta?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Flat solid pop-colour folder shape with a classic top tab.
 * Shows a small uploaded client logo on the top-left corner when provided.
 * Stays completely plain when no logo exists.
 */
export function FolderVisual({
  color,
  logo,
  logoAlt = "Client logo",
  label,
  meta,
  onClick,
  className = "",
}: FolderVisualProps) {
  const palette = POP_COLORS[color];

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`group relative w-full select-none ${
        onClick ? "cursor-pointer focus:outline-none" : ""
      } ${className}`}
    >
      {/* Folder Tab */}
      <div className="flex items-end">
        <div
          className="h-[18px] w-[42%] rounded-t-[10px] transition-colors"
          style={{ backgroundColor: palette.folderTabHex }}
        />
        <div className="flex-1 h-[10px]" />
      </div>

      {/* Folder Body */}
      <div
        className="relative w-full h-[128px] rounded-b-[18px] rounded-tr-[18px] px-4 pt-3.5 pb-3.5 flex flex-col justify-between transition-transform group-hover:-translate-y-0.5"
        style={{ backgroundColor: palette.hex, color: palette.textOnSolid }}
      >
        {/* Top-left client logo (only rendered if uploaded; otherwise plain) */}
        <div className="flex items-start justify-between">
          {logo ? (
            <div className="w-9 h-9 rounded-[10px] bg-white p-1 border border-black/10 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={logo}
                alt={logoAlt}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-9 h-9" aria-hidden="true" />
          )}
        </div>

        {/* Folder Name & Meta */}
        {(label || meta) && (
          <div className="min-w-0">
            {label && (
              <p className="text-[20px] font-bold leading-tight truncate">
                {label}
              </p>
            )}
            {meta && (
              <p className="text-[14px] font-medium opacity-80 leading-tight mt-0.5 truncate">
                {meta}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
