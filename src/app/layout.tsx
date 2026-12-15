// Change history
// - 2026-12-15: Added the shared StudyLea layout and metadata.

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StudyLea",
  description: "Prepared lessons and quizzes for students and teachers"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
