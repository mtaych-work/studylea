import { isValidImageUrl } from "@/lib/image-utils";

export const COVER_COLORS = [
  { key: "crimson", label: "Crimson Red", hex: "#dc2626", dark: "#7f1d1d" },
  { key: "orange", label: "Orange", hex: "#ea580c", dark: "#7c2d12" },
  { key: "amber", label: "Gold Amber", hex: "#d97706", dark: "#78350f" },
  { key: "lime", label: "Lime Green", hex: "#65a30d", dark: "#365314" },
  { key: "emerald", label: "Emerald", hex: "#059669", dark: "#064e3b" },
  { key: "teal", label: "Teal", hex: "#0d9488", dark: "#134e4a" },
  { key: "cyan", label: "Sky Cyan", hex: "#0284c7", dark: "#0c4a6e" },
  { key: "blue", label: "Royal Blue", hex: "#2563eb", dark: "#1e3a8a" },
  { key: "indigo", label: "Indigo", hex: "#4f46e5", dark: "#312e81" },
  { key: "violet", label: "Purple", hex: "#7c3aed", dark: "#4c1d95" },
  { key: "pink", label: "Magenta Pink", hex: "#db2777", dark: "#831843" },
  { key: "bronze", label: "Warm Brown", hex: "#92400e", dark: "#451a03" },
  { key: "slate", label: "Charcoal", hex: "#475569", dark: "#0f172a" },
] as const;

export const COVER_PATTERNS = [
  { key: "dots", label: "Dots" },
  { key: "diagonal", label: "Diagonal" },
  { key: "grid", label: "Grid" },
  { key: "rings", label: "Rings" },
  { key: "crosshatch", label: "Crosshatch" },
  { key: "stripes", label: "Stripes" },
  { key: "waves", label: "Waves" },
  { key: "checker", label: "Checker" },
  { key: "bubbles", label: "Bubbles" },
  { key: "mesh", label: "Mesh" },
  { key: "none", label: "Clean" },
] as const;

export type CoverColorKey = (typeof COVER_COLORS)[number]["key"];
export type CoverPatternKey = (typeof COVER_PATTERNS)[number]["key"];

export type CoverPreset = {
  color: CoverColorKey | "auto";
  pattern: CoverPatternKey | "auto";
};

const COLOR_KEYS = new Set<string>(COVER_COLORS.map((c) => c.key));
const PATTERN_KEYS = new Set<string>(COVER_PATTERNS.map((p) => p.key));

export function parseCoverPreset(value: string | null | undefined): CoverPreset | null {
  if (!value || !value.startsWith("preset:")) return null;
  const parts = value.split(":");
  if (parts.length !== 3) return null;
  const color = parts[1];
  const pattern = parts[2];
  if (color !== "auto" && !COLOR_KEYS.has(color)) return null;
  if (pattern !== "auto" && !PATTERN_KEYS.has(pattern)) return null;
  return {
    color: color as CoverColorKey | "auto",
    pattern: pattern as CoverPatternKey | "auto",
  };
}

export function formatCoverPreset(color: CoverColorKey | "auto", pattern: CoverPatternKey | "auto"): string | null {
  if (color === "auto" && pattern === "auto") return null;
  return `preset:${color}:${pattern}`;
}

export function isValidCoverValue(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return Boolean(parseCoverPreset(trimmed)) || isValidImageUrl(trimmed);
}

export function coverColorHex(key: CoverColorKey): string {
  return COVER_COLORS.find((c) => c.key === key)?.hex ?? "#2563eb";
}

export function coverColorDarkHex(key: CoverColorKey): string {
  return COVER_COLORS.find((c) => c.key === key)?.dark ?? "#1e293b";
}
