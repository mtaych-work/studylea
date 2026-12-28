import type { Metadata } from "next";
import localFont from "next/font/local";
import { getServerSession } from "next-auth";
import "./globals.css";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { normalizeUserPreferences, themeInitScript } from "@/lib/theme";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "StudyLea",
  description: "Classroom learning and assessment platform for tutors and students.",
  icons: {
    icon: "/favicon.ico",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let prefs = normalizeUserPreferences(null);
  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { preferences: true },
      });
      prefs = normalizeUserPreferences(user?.preferences);
    }
  } catch {
    // Fall back to defaults when DB/session is unavailable (e.g. build time).
  }

  return (
    <html
      lang="en"
      className={prefs.theme === "dark" ? "dark" : undefined}
      data-theme-locked={prefs.theme ? "1" : undefined}
      data-font-size={prefs.fontSize}
      data-font-family={prefs.fontFamily}
      data-accent={prefs.accent}
      data-surface={prefs.surface}
      data-wallpaper={prefs.wallpaper}
      data-card-pattern={prefs.cardPattern}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
