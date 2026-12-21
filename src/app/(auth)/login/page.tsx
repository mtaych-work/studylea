/**
 * Change history:
 * - Changed: contribution blurb restyled as a low-key line below the sign-in button, with a dismiss control.
 * - Added: dev-only `?previewBlurb=1` switch to always show the blurb (ignored in production builds).
 */
"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import IdealeaBrand from "@/components/IdealeaBrand";
import { fetchContributionBlurbConfig, shouldShowContributionBlurb, recordContributionBlurbShown } from "@/lib/contribution-blurb";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showBlurb, setShowBlurb] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Dev-only preview: always show the blurb and skip the random roll and interval.
    // Not recorded as shown, so previews don't affect real visitors.
    const preview = process.env.NODE_ENV !== "production" &&
      new URLSearchParams(window.location.search).get("previewBlurb") === "1";
    if (preview) {
      setPreviewMode(true);
      setShowBlurb(true);
      return;
    }
    fetchContributionBlurbConfig().then((config) => {
      if (shouldShowContributionBlurb(config)) {
        setShowBlurb(true);
        recordContributionBlurbShown();
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    setLoading(true);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(result.error);
        return;
      }

      // Check account requirements: password change, then consent.
      try {
        const consentRes = await fetch("/api/consent");
        if (consentRes.ok) {
          const data: { accepted?: boolean; mustChangePassword?: boolean } = await consentRes.json();
          if (data.mustChangePassword) {
            router.push("/change-password");
            return;
          }
          if (data.accepted === false) {
            router.push("/consent");
            return;
          }
        }
      } catch (err) {
        console.error("Unable to reach consent endpoint", err);
      }
      router.push("/dashboard");
    } catch (err) {
      setError("An unexpected error occurred");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 px-4 py-8 dark:from-[#101a1a] dark:via-[#172625] dark:to-[#211e38]">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/" aria-label="Idealea home" className="group inline-flex flex-col items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-4">
            <span className="mb-4 transition group-hover:scale-105"><IdealeaBrand large /></span>
          </Link>
          <p className="text-gray-600 mt-2">Sign in to continue your learning journey</p>
        </div>

        <div className="bg-sky-200 rounded-3xl shadow-xl shadow-indigo-100 p-8 border border-indigo-50 dark:bg-slate-800 dark:border-white/10 dark:shadow-black/30">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email or student ID
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  className={cn(
                    "w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                    error && "border-red-500 focus:ring-red-500"
                  )}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com or S12345"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                <input
                  type="password"
                  required
                  className={cn(
                    "w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                    error && "border-red-500 focus:ring-red-500"
                  )}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className={cn(
                "w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white transition-all disabled:opacity-70",
                "bg-indigo-600 hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-300 focus:outline-none"
              )}
            >
              {loading ? "Signing in..." : "Sign in"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {showBlurb && (
            <div role="note" aria-label="Support StudyLea" className="mt-5 flex items-center justify-between gap-3 text-xs text-gray-600 dark:text-slate-400">
              <p className="min-w-0">
                {previewMode && <span className="mr-1 font-bold text-amber-700 dark:text-amber-300">[preview]</span>}
                Enjoying StudyLea? Voluntary contributions help keep it running.{" "}
                <Link href="/support" className="font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-500 dark:text-indigo-300">
                  Learn more
                </Link>
              </p>
              <button type="button" onClick={() => setShowBlurb(false)} aria-label="Dismiss" className="shrink-0 rounded p-1 text-gray-500 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-500 dark:hover:text-slate-300">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-gray-600">
            Don&apos;t have an account?{" "}
            <Link
              href="/register"
              className="font-medium text-indigo-600 hover:text-indigo-500"
            >
              Create an account
            </Link>
          </p>
          <p className="mt-3 text-center text-xs text-gray-500">
            Need help?{" "}
            <Link href="/guide" className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-600 dark:text-teal-300">
              View User Guide
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
