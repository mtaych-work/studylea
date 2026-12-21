import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import IdealeaBrand from "@/components/IdealeaBrand";
import ThemeToggle from "@/components/ThemeToggle";
import SmartBackButton from "@/components/SmartBackButton";

export default async function PublicPageHeader({
  backHref = "/",
  backLabel = "Home",
}: {
  backHref?: string;
  backLabel?: string;
}) {
  const session = await getServerSession(authOptions);
  const isSignedIn = Boolean(session?.user?.id);
  const resolvedFallbackHref = isSignedIn && backHref === "/" ? "/dashboard" : backHref;
  const resolvedFallbackLabel = isSignedIn && backLabel === "Home" ? "Back" : backLabel;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <SmartBackButton
            fallbackHref={resolvedFallbackHref}
            fallbackLabel={resolvedFallbackLabel}
          />
          <Link
            href={isSignedIn ? "/dashboard" : "/"}
            aria-label="Studylea home"
            className="hidden sm:inline-flex"
          >
            <IdealeaBrand />
          </Link>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          {!isSignedIn && (
            <>
              <Link
                href="/login"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-white sm:text-sm"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 sm:text-sm"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
