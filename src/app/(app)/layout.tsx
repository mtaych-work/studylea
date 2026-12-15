// Change history
// - 2026-12-15: Added shared authenticated navigation and sign-out control.

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import SignOutButton from "@/components/SignOutButton";
import ThemeToggle from "@/components/ThemeToggle";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  return (
    <div>
      <nav className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/dashboard" className="font-black text-navy">Study<span className="text-aqua">Lea</span></Link>
          <div className="flex items-center gap-3">
            {session.user.role === "TEACHER" && <Link href="/teacher/lessons" className="text-sm font-bold">Create lesson</Link>}
            <Link href="/support" className="text-sm font-bold">Support</Link>
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </nav>
      {children}
    </div>
  );
}
