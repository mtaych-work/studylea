"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";

export default function LoginPage() {
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      email: String(form.get("email")),
      password: String(form.get("password")),
      redirect: false
    });
    if (result?.error) setError("Email or password is incorrect.");
    else window.location.href = "/dashboard";
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-black text-navy">Study<span className="text-aqua">Lea</span></Link>
          <ThemeToggle />
        </div>
        <h1 className="mt-5 text-3xl font-black text-navy">Welcome back</h1>
        <div className="mt-6 space-y-4">
          <label className="block text-sm font-bold">Email<input name="email" type="email" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
          <label className="block text-sm font-bold">Password<input name="password" type="password" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
        </div>
        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
        <button className="mt-5 w-full rounded-xl bg-navy px-4 py-3 font-black text-white">Log in</button>
        <p className="mt-4 text-center text-sm">New to StudyLea? <Link href="/register" className="font-bold underline">Register</Link></p>
      </form>
    </main>
  );
}
