"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function CreateQuizPanel({ lessonId }: { lessonId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const questions = [1, 2, 3].map((number) => ({
      prompt: String(form.get(`prompt${number}`) || "").trim(),
      options: [1, 2, 3].map((optionNumber) => String(form.get(`option${number}_${optionNumber}`) || "").trim()),
      answerIndex: Number(form.get(`answer${number}`))
    }));
    if (questions.some((question) => !question.prompt || question.options.some((option) => !option))) {
      setError("Complete all quiz questions and options.");
      return;
    }
    const response = await fetch("/api/quizzes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId, title: String(form.get("title")), questions })
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Unable to create quiz.");
    else router.refresh();
  }

  return (
    <form onSubmit={submit} className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
      <h2 className="text-xl font-black">Create quiz</h2>
      <label className="mt-4 block font-bold">Quiz title<input name="title" required className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3" /></label>
      {[1, 2, 3].map((number) => (
        <fieldset key={number} className="mt-5 rounded-xl border border-slate-200 p-4">
          <legend className="px-2 font-bold">Question {number}</legend>
          <input name={`prompt${number}`} required placeholder="Question" className="w-full rounded-xl border border-slate-300 px-3 py-3" />
          {[1, 2, 3].map((optionNumber) => (
            <input key={optionNumber} name={`option${number}_${optionNumber}`} required placeholder={`Option ${optionNumber}`} className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-3" />
          ))}
          <label className="mt-3 block text-sm font-bold">Correct option
            <select name={`answer${number}`} className="ml-2 rounded-lg border border-slate-300 px-2 py-2"><option value="0">1</option><option value="1">2</option><option value="2">3</option></select>
          </label>
        </fieldset>
      ))}
      {error && <p className="mt-4 text-sm font-bold text-red-700">{error}</p>}
      <button className="mt-5 rounded-xl bg-navy px-5 py-3 font-black text-white">Save quiz</button>
    </form>
  );
}
