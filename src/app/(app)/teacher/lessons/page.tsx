"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function CreateLessonPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = Object.fromEntries(form);
    body.isPublished = form.get("isPublished") === "on";
    const response = await fetch("/api/lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Unable to create lesson.");
    else router.push(`/lessons/${data.id}`);
    setLoading(false);
  }

  return (
    <main className="min-h-screen px-6 py-8">
      <form onSubmit={submit} className="mx-auto max-w-3xl rounded-3xl bg-white p-6 shadow-xl">
        <h1 className="text-3xl font-black text-navy">Prepare a lesson</h1>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <label className="font-bold">Title<input name="title" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
          <label className="font-bold">Subject<input name="subject" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
        </div>
        <label className="mt-4 block font-bold">Summary<textarea name="summary" required rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
        <label className="mt-4 block font-bold">Lesson content<textarea name="content" required rows={12} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="font-bold">Difficulty<select name="difficulty" className="ml-2 rounded-xl border border-slate-300 px-3 py-2"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
          <label className="font-bold"><input name="isPublished" type="checkbox" className="mr-2" />Publish to students</label>
        </div>
        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
        <button disabled={loading} className="mt-6 rounded-xl bg-navy px-5 py-3 font-black text-white">{loading ? "Saving..." : "Save lesson"}</button>
      </form>
    </main>
  );
}
