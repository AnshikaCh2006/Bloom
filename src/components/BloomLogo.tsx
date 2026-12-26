"use client";

import React from "react";

interface BloomLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

/**
 * Temporary five-petal flower symbol for Bloom until the finalized image is provided.
 * Uses flat solid Creative Pop colours with zero gradients.
 */
export function BloomLogo({
  size = 32,
  showWordmark = true,
  className = "",
}: BloomLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Bloom logo"
        className="shrink-0"
      >
        {/* 5 rounded petals arranged around center */}
        <circle cx="32" cy="14" r="11" fill="#7547F5" />
        <circle cx="49.1" cy="26.4" r="11" fill="#FF85B3" />
        <circle cx="42.6" cy="46.6" r="11" fill="#FF684A" />
        <circle cx="21.4" cy="46.6" r="11" fill="#B9E85B" />
        <circle cx="14.9" cy="26.4" r="11" fill="#FFD84D" />
        {/* Clean flat center */}
        <circle cx="32" cy="32" r="9" fill="#FFFFFF" />
      </svg>
      {showWordmark && (
        <span className="text-[28px] font-extrabold leading-none tracking-[-0.03em] text-[#14121d]">
          Bloom
        </span>
      )}
    </span>
  );
}
