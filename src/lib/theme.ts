export const THEME_STORAGE_KEY = "mindvault-theme";
export const FONT_SIZE_STORAGE_KEY = "studylea-font-size";
export const FONT_FAMILY_STORAGE_KEY = "studylea-font-family";

export type FontSizeOption = "sm" | "md" | "lg" | "xl";
export type FontFamilyOption = "sans" | "serif" | "mono" | "readable";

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

export function applyFontSettings(size: FontSizeOption, family: FontFamilyOption) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.fontSize = size;
  document.documentElement.dataset.fontFamily = family;
}

// Runs before paint to avoid a light-to-dark or font flash. Keep in sync with ThemeToggle and ProfilePage.
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var dark=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(dark)document.documentElement.classList.add("dark");var fs=localStorage.getItem("${FONT_SIZE_STORAGE_KEY}");if(fs==="sm"||fs==="md"||fs==="lg"||fs==="xl"){document.documentElement.dataset.fontSize=fs;}var ff=localStorage.getItem("${FONT_FAMILY_STORAGE_KEY}");if(ff==="sans"||ff==="serif"||ff==="mono"||ff==="readable"){document.documentElement.dataset.fontFamily=ff;}}catch(e){}})();`;
