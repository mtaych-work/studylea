/**
 * Public read-only page for a shared lesson, opened with a share token.
 * It shows only the one lesson behind the token: no lesson ID, no other lessons, and no navigation to them.
 * Expired or unknown links show a message with a link to StudyLea's configured landing page URL.
 *
 * Change history:
 * - 2026-12-18: Replaced Idealea branding/URL with StudyLea and dynamic admin-configured landing page URL.
 */
import type { Metadata } from "next";
import { Leaf } from "lucide-react";
import LessonReader from "@/components/LessonReader";
import ThemeToggle from "@/components/ThemeToggle";
import { loadSharedLesson } from "@/lib/lesson-sharing";
import { getLandingPageUrl } from "@/lib/landing-url";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared lesson — StudyLea",
  robots: { index: false, follow: false },
};

/**
 * Renders the shared lesson for a valid token, or the expired-link message when the token cannot be used.
 */
export default async function SharedLessonPage({ params }: { params: { token: string } }) {
  const [lesson, landingPageUrl] = await Promise.all([
    loadSharedLesson(params.token),
    getLandingPageUrl(),
  ]);

  if (!lesson) {
    return (
      <main className="flex min-h-screen flex-col bg-[#f5f7f2] dark:bg-[#101a1a]">
        <header className="flex h-16 items-center justify-end px-4 sm:px-6"><ThemeToggle /></header>
        <section className="flex flex-1 items-center justify-center px-4 pb-24">
          <div className="max-w-md rounded-3xl border border-gray-200 bg-white p-8 text-center shadow-sm dark:border-white/10 dark:bg-[#172625]">
            <h1 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">This shared lesson has expired</h1>
            <p className="mt-3 text-sm text-gray-600 dark:text-slate-300">Shared lessons are only available for a limited time. Visit StudyLea to explore lessons of your own.</p>
            <a href={landingPageUrl} className="mt-6 inline-flex rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200">Go to StudyLea</a>
          </div>
        </section>
        <StatusBar landingPageUrl={landingPageUrl} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] pb-24 dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-end border-b border-gray-200 bg-white/85 px-4 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90 sm:px-6"><ThemeToggle /></header>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <LessonReader lesson={{ ...lesson, id: "shared" }} />
      </div>
      <StatusBar landingPageUrl={landingPageUrl} />
    </main>
  );
}

/**
 * Fixed bottom bar with a short pitch; the bold "StudyLea" links to the configured landing page URL.
 */
function StatusBar({ landingPageUrl }: { landingPageUrl: string }) {
  return (
    <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/90 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/95">
      <div className="mx-auto flex max-w-3xl items-center justify-center gap-2.5 text-base text-gray-700 dark:text-slate-200">
        <Leaf className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <span>Enjoyed this lesson? Explore lessons and quizzes on <a href={landingPageUrl} className="font-black text-teal-700 hover:underline dark:text-teal-300">StudyLea</a>.</span>
      </div>
    </footer>
  );
}
