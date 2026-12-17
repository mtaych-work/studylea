"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

type ConsentState = { accepted: boolean; trialEndsAt: string | null; role: string; mustChangePassword?: boolean };

export default function ConsentPage() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [declined, setDeclined] = useState<ConsentState | null>(null);

  useEffect(() => {
    fetch("/api/consent")
      .then(async (res) => {
        if (res.status === 401) return router.replace("/login");
        const data: ConsentState = await res.json();
        if (data.accepted) {
          // Students with a default password must change it before continuing.
          if (data.mustChangePassword) {
            router.replace("/change-password");
          } else {
            router.replace("/dashboard");
          }
          return;
        }
        setLoading(false);
      })
      .catch(() => setError("Could not load your account. Please refresh the page."));
  }, [router]);

  const save = async (accept: boolean) => {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accept }),
      });
      if (!res.ok) throw new Error();
      const data: ConsentState = await res.json();
      if (accept) {
        // Students with a default password must change it before continuing.
        if (data.mustChangePassword) {
          router.replace("/change-password");
        } else {
          router.replace("/dashboard");
        }
        return;
      }
      setDeclined(data);
    } catch {
      setError("Could not save your choice. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <main className="min-h-screen" />;

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 px-4 py-8 dark:from-[#101a1a] dark:via-[#172625] dark:to-[#211e38]">
      <section className="w-full max-w-md rounded-3xl border border-indigo-50 bg-sky-200 p-8 shadow-xl shadow-indigo-100 dark:border-white/10 dark:bg-slate-800 dark:shadow-black/30">
        {declined ? (
          <>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Continuing on a trial account</h1>
            <p className="mt-3 text-sm leading-6 text-gray-700 dark:text-slate-300">
              {declined.trialEndsAt
                ? `Your account is on trial access until ${new Date(declined.trialEndsAt).toLocaleDateString()}. You will be asked to review the Terms of Use and Privacy Policy each time you sign in until you accept them.`
                : "Your account is not on a time-limited trial. You will be asked to review the Terms of Use and Privacy Policy each time you sign in until you accept them."}
            </p>
            <button
              type="button"
              onClick={() => router.replace("/dashboard")}
              className="mt-6 flex w-full items-center justify-center rounded-xl bg-indigo-600 py-3 font-semibold text-white transition-all hover:bg-indigo-700"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Review our terms</h1>
            <p className="mt-3 text-sm leading-6 text-gray-700 dark:text-slate-300">
              Please read the <Link href="/terms?from=consent" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">Terms of Use</Link> and the{" "}
              <Link href="/privacy?from=consent" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">Privacy Policy</Link>, then tick the box to accept them.
            </p>

            <label className="mt-6 flex items-start gap-3 text-sm text-gray-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>I have read and agree to the Terms of Use and Privacy Policy.</span>
            </label>

            {error && <p className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

            <button
              type="button"
              onClick={() => save(true)}
              disabled={!checked || saving}
              className={cn(
                "mt-6 flex w-full items-center justify-center rounded-xl bg-indigo-600 py-3 font-semibold text-white transition-all hover:bg-indigo-700 disabled:opacity-60"
              )}
            >
              {saving ? "Saving..." : "Accept and continue"}
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => save(false)}
              disabled={saving}
              className="mt-3 w-full rounded-xl py-3 text-sm font-medium text-gray-700 underline-offset-4 hover:underline disabled:opacity-60 dark:text-slate-300"
            >
              Not now, continue on trial
            </button>
          </>
        )}
      </section>
    </main>
  );
}