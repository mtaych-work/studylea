"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

export default function RegisterPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form))
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Registration failed.");
      setLoading(false);
      return;
    }
    await signIn("credentials", { email: String(form.get("email")), password: String(form.get("password")), callbackUrl: "/dashboard" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-black text-navy">Study<span className="text-aqua">Lea</span></Link>
          <ThemeToggle />
        </div>
        <h1 className="mt-5 text-3xl font-black text-navy">Create your account</h1>
        <div className="mt-6 space-y-4">
          <label className="block text-sm font-bold">Name<input name="name" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
          <label className="block text-sm font-bold">Email<input name="email" type="email" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
          <label className="block text-sm font-bold">Password<input name="password" type="password" minLength={8} required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
          <fieldset className="rounded-xl border border-slate-300 p-3">
            <legend className="px-2 text-sm font-bold">I am a</legend>
            <label className="mr-6"><input type="radio" name="role" value="STUDENT" defaultChecked /> Student</label>
            <label><input type="radio" name="role" value="TEACHER" /> Teacher</label>
          </fieldset>
          <label className="flex gap-2 text-sm"><input name="terms" type="checkbox" value="accepted" required /><span>I accept the <Link href="/terms" className="underline">Terms of Use</Link>.</span></label>
          <label className="flex gap-2 text-sm"><input name="privacy" type="checkbox" value="accepted" required /><span>I accept the <Link href="/privacy" className="underline">Privacy Policy</Link>.</span></label>
        </div>
        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
        <button disabled={loading} className="mt-5 w-full rounded-xl bg-navy px-4 py-3 font-black text-white">{loading ? "Creating..." : "Create account"}</button>
        <p className="mt-4 text-center text-sm">Already registered? <Link href="/login" className="font-bold underline">Log in</Link></p>
      </form>
    </main>
  );
}
