// Change history
// - 2026-12-15: Created the public StudyLea landing page.

import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";

export default function HomePage() {
  return (
    <main className="min-h-screen">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="text-2xl font-bold dark:text-teal-300">
          <Link href="/" className="flex items-center gap-3" aria-label="Idealea home">
            <IdealeaBrand />
          </Link>
        </div>
        <div className="flex gap-3">
          <ThemeToggle />
          <Link href="/login" className="rounded-xl px-4 py-2 font-bold dark:text-white bg-navy/80">Log in</Link>
                    <Link href="/register" className="rounded-xl px-4 py-2 font-bold dark:text-white bg-navy/80">Register</Link>
        </div>
      </nav>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:grid-cols-2">
        <div>
          <p className="font-black uppercase tracking-widest text-aqua">Learn with purpose</p>
          <h1 className="mt-3 text-5xl font-black dark:text-white leading-tight">
<span className="text-teal-400 dark:text-teal-200">study</span>
<span className="text-teal-700 dark:text-teal-600">lea</span> : Lessons prepared by teachers. Learning measured clearly.
</h1>
          <p className="mt-5 max-w-xl text-lg dark:text-slate-300">A free tool for teachers and students to share short lessons, track learning progress, and build knowledge together.</p>
          <div className="mt-8 flex gap-3">
            <Link href="/register" className="rounded-xl bg-teal-600 px-6 py-3 font-bold text-white">Get started</Link>
                        <Link href="/support" className="rounded-xl border border-teal-300 bg-white px-6 py-3 font-bold text-teal-800 dark:text-teal-200">Support</Link>
          </div>
        </div>
        <div className="rounded-[2rem] bg-navy p-8 text-white shadow-xl">
          <div className="rounded-2xl bg-white p-6 text-navy">
            <p className="text-sm font-bold text-aqua">TODAY&apos;S LESSON</p>
            <h2 className="mt-2 text-2xl font-black">Understanding Photosynthesis</h2>
            <div className="mt-5 h-3 rounded-full bg-slate-100"><div className="h-3 w-3/4 rounded-full bg-aqua" /></div>
            <p className="mt-2 text-sm text-slate-500">Student progress: 75%</p>
          </div>
        </div>
      </section>
      <footer className="border-t border-slate-200 px-6 py-6 text-center text-sm dark:text-slate-400">
              <span className="font-bold dark:text-white">StudyLea</span>
              <span className="dark:text-slate-300">Free tool for teachers and students</span>
              <div className="mt-2 inline-flex gap-2">
                <Link href="/terms" className="underline dark:text-slate-400">Terms of Use</Link>
                <Link href="/privacy" className="underline dark:text-slate-400">Privacy Policy</Link>
                <Link href="/support" className="underline dark:text-slate-400">Support</Link>
              </div>
      </footer>
    </main>
  );
}
