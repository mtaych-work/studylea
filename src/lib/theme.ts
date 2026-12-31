export const THEME_STORAGE_KEY = "mindvault-theme";
export const FONT_SIZE_STORAGE_KEY = "studylea-font-size";
export const FONT_FAMILY_STORAGE_KEY = "studylea-font-family";
export const ACCENT_STORAGE_KEY = "studylea-accent-theme";
export const SURFACE_STORAGE_KEY = "studylea-surface-mood";
export const WALLPAPER_STORAGE_KEY = "studylea-wallpaper";
export const CARD_PATTERN_STORAGE_KEY = "studylea-card-pattern";

export type FontSizeOption = "sm" | "md" | "lg" | "xl";
export type FontFamilyOption = "sans" | "serif" | "mono" | "readable";
export type AccentOption =
  | "teal"
  | "cyan"
  | "sky"
  | "ocean"
  | "indigo"
  | "violet"
  | "orchid"
  | "fuchsia"
  | "rose"
  | "coral"
  | "crimson"
  | "terracotta"
  | "amber"
  | "gold"
  | "lime"
  | "forest"
  | "emerald"
  | "slate";
export type SurfaceOption =
  | "standard"
  | "warm"
  | "butter"
  | "terracotta"
  | "rose"
  | "plum"
  | "lavender"
  | "midnight"
  | "mint"
  | "forest"
  | "slate"
  | "obsidian";
export type WallpaperOption = "none" | "dots" | "grid" | "diagonal" | "aurora" | "waves" | "crosshatch" | "diamonds" | "blueprint";
export type CardPatternOption = "none" | "arcs" | "rays" | "grid" | "dots" | "diamonds" | "stripes" | "frame";

export const FONT_SIZE_OPTIONS: { value: FontSizeOption; label: string; sample: string }[] = [
  { value: "sm", label: "Small", sample: "14px" },
  { value: "md", label: "Medium (Default)", sample: "16px" },
  { value: "lg", label: "Large", sample: "18px" },
  { value: "xl", label: "Extra Large", sample: "20px" },
];

export const FONT_FAMILY_OPTIONS: { value: FontFamilyOption; label: string; description: string }[] = [
  { value: "sans", label: "Default Sans", description: "Clean modern UI font" },
  { value: "readable", label: "High Readability", description: "Wide spacing (Verdana / Segoe UI)" },
  { value: "serif", label: "Serif", description: "Classic reading style (Georgia)" },
  { value: "mono", label: "Monospace", description: "Fixed-width coding font" },
];

export const ACCENT_OPTIONS: { value: AccentOption; label: string; swatch: string }[] = [
  { value: "teal", label: "Teal (Default)", swatch: "#0d9488" },
  { value: "cyan", label: "Cyan", swatch: "#0891b2" },
  { value: "sky", label: "Sky Blue", swatch: "#0284c7" },
  { value: "ocean", label: "Ocean Blue", swatch: "#2563eb" },
  { value: "indigo", label: "Indigo", swatch: "#4f46e5" },
  { value: "violet", label: "Purple", swatch: "#7c3aed" },
  { value: "orchid", label: "Orchid", swatch: "#9333ea" },
  { value: "fuchsia", label: "Fuchsia", swatch: "#c026d3" },
  { value: "rose", label: "Rose Pink", swatch: "#db2777" },
  { value: "coral", label: "Coral", swatch: "#f43f5e" },
  { value: "crimson", label: "Crimson", swatch: "#dc2626" },
  { value: "terracotta", label: "Orange", swatch: "#ea580c" },
  { value: "amber", label: "Amber", swatch: "#d97706" },
  { value: "gold", label: "Gold", swatch: "#ca8a04" },
  { value: "lime", label: "Lime", swatch: "#65a30d" },
  { value: "forest", label: "Forest Green", swatch: "#16a34a" },
  { value: "emerald", label: "Emerald", swatch: "#059669" },
  { value: "slate", label: "Slate", swatch: "#475569" },
];

export const SURFACE_OPTIONS: {
  value: SurfaceOption;
  label: string;
  description: string;
  lightSwatch: string;
  darkSwatch: string;
}[] = [
  { value: "standard", label: "Standard", description: "Default slate & teal surfaces", lightSwatch: "#f5f7f2", darkSwatch: "#101a1a" },
  { value: "butter", label: "Sunny Yellow", description: "Pastel yellow / rich ochre", lightSwatch: "#fce682", darkSwatch: "#3f340e" },
  { value: "terracotta", label: "Peach Coral", description: "Warm orange / deep copper", lightSwatch: "#fcc5a4", darkSwatch: "#4e2410" },
  { value: "rose", label: "Bubblegum Pink", description: "Pastel pink / deep berry", lightSwatch: "#fbbad0", darkSwatch: "#4f182e" },
  { value: "plum", label: "Magenta Plum", description: "Orchid pink / rich plum", lightSwatch: "#ebb3ea", darkSwatch: "#46194a" },
  { value: "lavender", label: "Soft Purple", description: "Pastel purple / royal violet", lightSwatch: "#d3bbfc", darkSwatch: "#311e59" },
  { value: "midnight", label: "Sky Blue", description: "Pastel blue / deep navy", lightSwatch: "#a8d2fb", darkSwatch: "#14305c" },
  { value: "mint", label: "Bright Aqua", description: "Fresh teal / deep ocean", lightSwatch: "#9fe8e0", darkSwatch: "#11403e" },
  { value: "forest", label: "Fresh Green", description: "Pastel green / deep forest", lightSwatch: "#b6e8bd", darkSwatch: "#154026" },
  { value: "warm", label: "Warm Cream", description: "Soft sand / warm espresso", lightSwatch: "#ecd3a8", darkSwatch: "#382819" },
  { value: "slate", label: "Cool Gray", description: "Neutral steel / graphite", lightSwatch: "#c8d3de", darkSwatch: "#252c36" },
  { value: "obsidian", label: "High Contrast", description: "Pure white / obsidian OLED", lightSwatch: "#ffffff", darkSwatch: "#020203" },
];

export const WALLPAPER_OPTIONS: { value: WallpaperOption; label: string }[] = [
  { value: "none", label: "None" },
  { value: "dots", label: "Soft Dots" },
  { value: "grid", label: "Graph Grid" },
  { value: "diagonal", label: "Diagonal" },
  { value: "crosshatch", label: "Crosshatch" },
  { value: "diamonds", label: "Diamonds" },
  { value: "blueprint", label: "Blueprint" },
  { value: "aurora", label: "Aurora Glow" },
  { value: "waves", label: "Rings" },
];

export const CARD_PATTERN_OPTIONS: { value: CardPatternOption; label: string }[] = [
  { value: "none", label: "Clean" },
  { value: "arcs", label: "Arcs" },
  { value: "rays", label: "Rays" },
  { value: "grid", label: "Grid" },
  { value: "dots", label: "Dots" },
  { value: "diamonds", label: "Diamonds" },
  { value: "stripes", label: "Stripes" },
  { value: "frame", label: "Frame" },
];

export type ThemeModeOption = "light" | "dark";

export type UserDisplayPreferences = {
  theme?: ThemeModeOption;
  fontSize: FontSizeOption;
  fontFamily: FontFamilyOption;
  accent: AccentOption;
  surface: SurfaceOption;
  wallpaper: WallpaperOption;
  cardPattern: CardPatternOption;
  brainBreaksEnabled: boolean;
};

export const DEFAULT_USER_PREFERENCES: UserDisplayPreferences = {
  fontSize: "md",
  fontFamily: "sans",
  accent: "teal",
  surface: "standard",
  wallpaper: "none",
  cardPattern: "none",
  brainBreaksEnabled: true,
};

const VALID_FONT_SIZES = new Set<string>(FONT_SIZE_OPTIONS.map((o) => o.value));
const VALID_FONT_FAMILIES = new Set<string>(FONT_FAMILY_OPTIONS.map((o) => o.value));
const VALID_ACCENTS = new Set<string>(ACCENT_OPTIONS.map((o) => o.value));
const VALID_SURFACES = new Set<string>(SURFACE_OPTIONS.map((o) => o.value));
const VALID_WALLPAPERS = new Set<string>(WALLPAPER_OPTIONS.map((o) => o.value));
const VALID_CARD_PATTERNS = new Set<string>(CARD_PATTERN_OPTIONS.map((o) => o.value));

export function normalizeUserPreferences(raw: unknown): UserDisplayPreferences {
  const rec = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    ...(rec.theme === "dark" || rec.theme === "light" ? { theme: rec.theme } : {}),
    fontSize: typeof rec.fontSize === "string" && VALID_FONT_SIZES.has(rec.fontSize) ? (rec.fontSize as FontSizeOption) : DEFAULT_USER_PREFERENCES.fontSize,
    fontFamily: typeof rec.fontFamily === "string" && VALID_FONT_FAMILIES.has(rec.fontFamily) ? (rec.fontFamily as FontFamilyOption) : DEFAULT_USER_PREFERENCES.fontFamily,
    accent: typeof rec.accent === "string" && VALID_ACCENTS.has(rec.accent) ? (rec.accent as AccentOption) : DEFAULT_USER_PREFERENCES.accent,
    surface: typeof rec.surface === "string" && VALID_SURFACES.has(rec.surface) ? (rec.surface as SurfaceOption) : DEFAULT_USER_PREFERENCES.surface,
    wallpaper: typeof rec.wallpaper === "string" && VALID_WALLPAPERS.has(rec.wallpaper) ? (rec.wallpaper as WallpaperOption) : DEFAULT_USER_PREFERENCES.wallpaper,
    cardPattern: typeof rec.cardPattern === "string" && VALID_CARD_PATTERNS.has(rec.cardPattern) ? (rec.cardPattern as CardPatternOption) : DEFAULT_USER_PREFERENCES.cardPattern,
    brainBreaksEnabled: typeof rec.brainBreaksEnabled === "boolean" ? rec.brainBreaksEnabled : DEFAULT_USER_PREFERENCES.brainBreaksEnabled,
  };
}

export function extractValidPreferencePatch(raw: unknown): Partial<UserDisplayPreferences> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const rec = raw as Record<string, unknown>;
  const patch: Partial<UserDisplayPreferences> = {};
  if (rec.theme === "dark" || rec.theme === "light") patch.theme = rec.theme;
  if (typeof rec.fontSize === "string" && VALID_FONT_SIZES.has(rec.fontSize)) patch.fontSize = rec.fontSize as FontSizeOption;
  if (typeof rec.fontFamily === "string" && VALID_FONT_FAMILIES.has(rec.fontFamily)) patch.fontFamily = rec.fontFamily as FontFamilyOption;
  if (typeof rec.accent === "string" && VALID_ACCENTS.has(rec.accent)) patch.accent = rec.accent as AccentOption;
  if (typeof rec.surface === "string" && VALID_SURFACES.has(rec.surface)) patch.surface = rec.surface as SurfaceOption;
  if (typeof rec.wallpaper === "string" && VALID_WALLPAPERS.has(rec.wallpaper)) patch.wallpaper = rec.wallpaper as WallpaperOption;
  if (typeof rec.cardPattern === "string" && VALID_CARD_PATTERNS.has(rec.cardPattern)) patch.cardPattern = rec.cardPattern as CardPatternOption;
  if (typeof rec.brainBreaksEnabled === "boolean") patch.brainBreaksEnabled = rec.brainBreaksEnabled;
  return patch;
}

export function applyFontSettings(size: FontSizeOption, family: FontFamilyOption) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.fontSize = size;
  document.documentElement.dataset.fontFamily = family;
}

export function applyAppearanceSettings(
  accent: AccentOption,
  surface: SurfaceOption,
  wallpaper: WallpaperOption,
  cardPattern: CardPatternOption,
) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.accent = accent;
  document.documentElement.dataset.surface = surface;
  document.documentElement.dataset.wallpaper = wallpaper;
  document.documentElement.dataset.cardPattern = cardPattern;
}

// Runs before paint only to match system dark preference when signed out (no shared browser-level user profile settings).
export const themeInitScript = `(function(){try{var d=document.documentElement;if(!d.dataset.themeLocked){var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;if(dark)d.classList.add("dark");}}catch(e){}})();`;
