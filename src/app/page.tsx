// Change history
// - 2026-12-15: Created the public StudyLea landing page.

import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

export default function HomePage() {
  return (
    <main className="min-h-screen">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="text-2xl font-black text-navy">Study<span className="text-aqua">Lea</span></div>
        <div className="flex gap-3">
          <ThemeToggle />
          <Link href="/login" className="rounded-xl px-4 py-2 font-bold text-navy">Log in</Link>
          <Link href="/register" className="rounded-xl bg-navy px-4 py-2 font-bold text-white">Register</Link>
        </div>
      </nav>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:grid-cols-2">
        <div>
          <p className="font-black uppercase tracking-widest text-aqua">Learn with purpose</p>
          <h1 className="mt-3 text-5xl font-black leading-tight text-navy">Lessons prepared by teachers. Learning measured clearly.</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">StudyLea gives teachers a focused place to publish lessons and quizzes, and gives students a simple place to learn and practise.</p>
          <div className="mt-8 flex gap-3">
            <Link href="/register" className="rounded-xl bg-aqua px-6 py-3 font-black text-navy">Start learning</Link>
            <Link href="/support" className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-black text-navy">Support StudyLea</Link>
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
      <footer className="border-t border-slate-200 px-6 py-6 text-center text-sm text-slate-500">
        <Link href="/terms" className="mx-3 underline">Terms of Use</Link>
        <Link href="/privacy" className="mx-3 underline">Privacy Policy</Link>
        <Link href="/support" className="mx-3 underline">Support</Link>
      </footer>
    </main>
  );
}
