export const THEME_STORAGE_KEY = "mindvault-theme";

// Runs before paint to avoid a light-to-dark flash. Keep in sync with ThemeToggle.
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");var dark=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;if(dark)document.documentElement.classList.add("dark");}catch(e){}})();`;
