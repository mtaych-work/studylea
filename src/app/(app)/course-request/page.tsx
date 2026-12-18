import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import CourseRequestForm from "../dashboard/CourseRequestForm";

export default async function CourseRequestPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (session.user.role?.toUpperCase() === "ADMIN") redirect("/dashboard");

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
          <div className="flex items-center gap-3"><span className="font-extrabold text-gray-900 dark:text-white">Suggest a course</span><ThemeToggle /></div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6"><h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">Request a course</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Tell us what you want to learn. You can follow your request status in <Link href="/profile" className="font-semibold text-violet-700 underline dark:text-violet-300">Profile</Link>.</p></div>
        <CourseRequestForm />
      </div>
    </main>
  );
}
