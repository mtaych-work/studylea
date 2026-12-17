import Link from "next/link";
import { Clock3, Sparkles } from "lucide-react";

export default function TrialExpiredPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#f5f7f2] via-white to-amber-50 px-4 py-12 dark:from-[#101a1a] dark:via-slate-900 dark:to-[#352b24]">
      <section className="w-full max-w-xl rounded-[2rem] border border-amber-400 bg-amber-200 p-8 text-center shadow-xl dark:border-amber-300/15 dark:bg-slate-800 sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-200 text-amber-900 dark:bg-amber-300/15 dark:text-amber-200"><Clock3 className="h-8 w-8" /></span>
        <p className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-amber-900 dark:text-amber-200"><Sparkles className="h-4 w-4" />Idealea access</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Your trial has ended</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-slate-300">Your account is still here, but its trial access has expired. Contact your Idealea administrator to extend your access.</p>
        <Link href="/" className="mt-7 inline-flex rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200">Back to Idealea home</Link>
      </section>
    </main>
  );
}
