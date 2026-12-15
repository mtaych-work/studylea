// Change history
// - 2026-12-15: Added the shared StudyLea layout and metadata.
// - 2026-12-15: Added persistent light and dark theme support.

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudyLea",
  description: "Prepared lessons and quizzes for students and teachers"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const themeInitScript = `
    (function () {
      try {
        var saved = localStorage.getItem("studylea-theme");
        var preferredDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        var theme = saved === "light" || saved === "dark" ? saved : (preferredDark ? "dark" : "light");
        document.documentElement.classList.toggle("dark", theme === "dark");
        document.documentElement.style.colorScheme = theme;
      } catch (_) {}
    })();
  `;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
