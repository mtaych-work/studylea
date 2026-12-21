"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, User, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import IdealeaBrand from "@/components/IdealeaBrand";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"STUDENT" | "TUTOR">("TUTOR");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, acceptedTerms, role }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Registration failed");
        setLoading(false);
        return;
      }

      router.push("/login");
    } catch {
      setError("An unexpected error occurred");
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
          <p className="text-gray-600 mt-2">Create your account to start your access trial</p>
        </div>

        <div className="bg-emerald-200 rounded-3xl shadow-xl shadow-indigo-100 p-8 border border-indigo-50 dark:bg-slate-800 dark:border-white/10 dark:shadow-black/30">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Full name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  required
                  className={cn(
                    "w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                    error && "border-red-500 focus:ring-red-500"
                  )}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 w-5 h-5" />
                <input
                  type="email"
                  required
                  className={cn(
                    "w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                    error && "border-red-500 focus:ring-red-500"
                  )}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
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
                  minLength={6}
                  className={cn(
                    "w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                    error && "border-red-500 focus:ring-red-500"
                  )}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <fieldset>
              <legend className="block text-sm font-medium text-gray-700 mb-1 dark:text-slate-200">Account type</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className={cn("flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold", role === "TUTOR" ? "border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-300 dark:bg-indigo-300/10 dark:text-indigo-200" : "border-gray-200 bg-gray-50 text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200")}>
                  <input type="radio" name="role" value="TUTOR" checked={role === "TUTOR"} onChange={() => setRole("TUTOR")} className="h-4 w-4 text-indigo-600" />
                  Tutor
                </label>
                <label className={cn("flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold", role === "STUDENT" ? "border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-300 dark:bg-indigo-300/10 dark:text-indigo-200" : "border-gray-200 bg-gray-50 text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200")}>
                  <input type="radio" name="role" value="STUDENT" checked={role === "STUDENT"} onChange={() => setRole("STUDENT")} className="h-4 w-4 text-indigo-600" />
                  Student
                </label>
              </div>
            </fieldset>

            <label className="flex items-start gap-3 text-sm text-gray-700 dark:text-slate-300">
              <input
                type="checkbox"
                required
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" target="_blank" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
                  Terms of Use
                </Link>{" "}
                and consent to the collection and use of my personal data as described in the{" "}
                <Link href="/privacy" target="_blank" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !acceptedTerms}
              className={cn(
                "w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white transition-all disabled:opacity-70",
                "bg-indigo-600 hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-300 focus:outline-none"
              )}
            >
              {loading ? "Creating account..." : "Create account"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-600">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
              Sign in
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
