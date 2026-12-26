"use client";

import React from "react";
import { Check } from "lucide-react";
import { PopColor } from "@/types/bloom";
import { POP_COLOR_KEYS, POP_COLORS } from "@/lib/constants";

interface PopColorPickerProps {
  value: PopColor;
  onChange: (color: PopColor) => void;
}

export function PopColorPicker({ value, onChange }: PopColorPickerProps) {
  return (
    <div className="flex items-center gap-2.5 flex-wrap">
      {POP_COLOR_KEYS.map((key) => {
        const swatch = POP_COLORS[key];
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-label={`Select ${swatch.label}`}
            title={swatch.label}
            className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-transform ${
              selected ? "scale-105 border-[#14121d]" : "border-transparent hover:scale-105"
            }`}
            style={{ backgroundColor: swatch.hex }}
          >
            {selected && (
              <Check
                className="w-4 h-4"
                strokeWidth={2.8}
                style={{ color: swatch.textOnSolid }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
