import { ContentType, PopColor } from "@/types/bloom";

export const POP_COLORS: Record<
  PopColor,
  {
    label: string;
    hex: string;
    pastelBorder: string;
    softBg: string;
    textOnSolid: string;
    folderTabHex: string;
  }
> = {
  purple: {
    label: "Purple",
    hex: "#7547F5",
    pastelBorder: "#DDD3FC",
    softBg: "#F4F0FE",
    textOnSolid: "#FFFFFF",
    folderTabHex: "#6235E0",
  },
  yellow: {
    label: "Yellow",
    hex: "#FFD84D",
    pastelBorder: "#FCEBB0",
    softBg: "#FFFBE6",
    textOnSolid: "#1B1726",
    folderTabHex: "#F0C632",
  },
  orange: {
    label: "Orange",
    hex: "#FF684A",
    pastelBorder: "#FFD1C7",
    softBg: "#FFF2EF",
    textOnSolid: "#FFFFFF",
    folderTabHex: "#E85538",
  },
  green: {
    label: "Green",
    hex: "#B9E85B",
    pastelBorder: "#DCF0B4",
    softBg: "#F6FCEE",
    textOnSolid: "#1B1726",
    folderTabHex: "#A5D645",
  },
  pink: {
    label: "Pink",
    hex: "#FF85B3",
    pastelBorder: "#FFD4E5",
    softBg: "#FFF2F7",
    textOnSolid: "#1B1726",
    folderTabHex: "#EE6F9F",
  },
};

export const POP_COLOR_KEYS: PopColor[] = [
  "purple",
  "yellow",
  "orange",
  "green",
  "pink",
];

export const CONTENT_TYPES: ContentType[] = [
  "Single Post",
  "Carousel",
  "Reel",
];

export const CONTENT_TYPE_STYLES: Record<
  ContentType,
  {
    color: PopColor;
    bg: string;
    border: string;
    text: string;
    softBg: string;
  }
> = {
  "Single Post": {
    color: "yellow",
    bg: "#FFD84D",
    border: "#F0C632",
    text: "#1B1726",
    softBg: "#FFFBE6",
  },
  Carousel: {
    color: "pink",
    bg: "#FF85B3",
    border: "#EE6F9F",
    text: "#1B1726",
    softBg: "#FFF2F7",
  },
  Reel: {
    color: "purple",
    bg: "#7547F5",
    border: "#6235E0",
    text: "#FFFFFF",
    softBg: "#F4F0FE",
  },
};

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function generateId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
