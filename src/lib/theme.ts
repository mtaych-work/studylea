export const THEME_STORAGE_KEY = "mindvault-theme";
export const FONT_SIZE_STORAGE_KEY = "studylea-font-size";
export const FONT_FAMILY_STORAGE_KEY = "studylea-font-family";
export const ACCENT_STORAGE_KEY = "studylea-accent-theme";
export const SURFACE_STORAGE_KEY = "studylea-surface-mood";
export const WALLPAPER_STORAGE_KEY = "studylea-wallpaper";
export const CARD_PATTERN_STORAGE_KEY = "studylea-card-pattern";

export type FontSizeOption = "sm" | "md" | "lg" | "xl";
export type FontFamilyOption = "sans" | "serif" | "mono" | "readable";
export type AccentOption = "teal" | "ocean" | "violet" | "emerald" | "amber" | "rose" | "crimson";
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
  { value: "ocean", label: "Ocean Blue", swatch: "#2563eb" },
  { value: "violet", label: "Purple", swatch: "#7c3aed" },
  { value: "emerald", label: "Emerald", swatch: "#059669" },
  { value: "amber", label: "Amber", swatch: "#d97706" },
  { value: "rose", label: "Rose Pink", swatch: "#db2777" },
  { value: "crimson", label: "Crimson", swatch: "#dc2626" },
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

// Runs before paint to avoid a light-to-dark, font, or appearance flash. Keep in sync with ThemeToggle and ProfilePage.
export const themeInitScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem("${THEME_STORAGE_KEY}");var dark=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(dark)d.classList.add("dark");var fs=localStorage.getItem("${FONT_SIZE_STORAGE_KEY}");if(fs==="sm"||fs==="md"||fs==="lg"||fs==="xl")d.dataset.fontSize=fs;var ff=localStorage.getItem("${FONT_FAMILY_STORAGE_KEY}");if(ff==="sans"||ff==="serif"||ff==="mono"||ff==="readable")d.dataset.fontFamily=ff;var ac=localStorage.getItem("${ACCENT_STORAGE_KEY}");if(ac==="teal"||ac==="ocean"||ac==="violet"||ac==="emerald"||ac==="amber"||ac==="rose"||ac==="crimson")d.dataset.accent=ac;var sf=localStorage.getItem("${SURFACE_STORAGE_KEY}");if(sf==="standard"||sf==="warm"||sf==="butter"||sf==="terracotta"||sf==="rose"||sf==="plum"||sf==="lavender"||sf==="midnight"||sf==="mint"||sf==="forest"||sf==="slate"||sf==="obsidian")d.dataset.surface=sf;var wp=localStorage.getItem("${WALLPAPER_STORAGE_KEY}");if(wp==="none"||wp==="dots"||wp==="grid"||wp==="diagonal"||wp==="crosshatch"||wp==="diamonds"||wp==="blueprint"||wp==="aurora"||wp==="waves")d.dataset.wallpaper=wp;var cp=localStorage.getItem("${CARD_PATTERN_STORAGE_KEY}");if(cp==="none"||cp==="arcs"||cp==="rays"||cp==="grid"||cp==="dots"||cp==="diamonds"||cp==="stripes"||cp==="frame")d.dataset.cardPattern=cp;}catch(e){}})();`;
