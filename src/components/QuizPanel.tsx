"use client";

import { FormEvent, useState } from "react";

type Question = { prompt: string; options: string[]; answerIndex: number };
type Props = { quiz: { id: string; title: string; questions: unknown }; lessonId: string };

export default function QuizPanel({ quiz, lessonId }: Props) {
  const questions = quiz.questions as Question[];
  const [answers, setAnswers] = useState<number[]>(questions.map(() => -1));
  const [result, setResult] = useState<string>("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (answers.some((answer) => answer < 0)) {
      setResult("Please answer every question.");
      return;
    }
    setLoading(true);
    const response = await fetch("/api/quiz-attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quizId: quiz.id, lessonId, answers })
    });
    const data = await response.json();
    if (response.ok) setResult(`You scored ${data.score} out of ${data.total}.`);
    else setResult(data.error || "Unable to submit quiz.");
    setLoading(false);
  }

  return (
    <form onSubmit={submit} className="mt-8 rounded-3xl bg-navy p-6 text-white">
      <p className="text-sm font-black uppercase tracking-widest text-aqua">Knowledge check</p>
      <h2 className="mt-2 text-2xl font-black">{quiz.title}</h2>
      <div className="mt-5 space-y-6">
        {questions.map((question, questionIndex) => (
          <fieldset key={questionIndex}>
            <legend className="font-bold">{questionIndex + 1}. {question.prompt}</legend>
            <div className="mt-3 space-y-2">
              {question.options.map((option, optionIndex) => (
                <label key={optionIndex} className="block rounded-xl bg-white/10 px-4 py-3">
                  <input
                    type="radio"
                    name={`question-${questionIndex}`}
                    checked={answers[questionIndex] === optionIndex}
                    onChange={() => setAnswers((current) => current.map((answer, index) => index === questionIndex ? optionIndex : answer))}
                    className="mr-3"
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {result && <p className="mt-5 rounded-xl bg-white p-3 font-black text-navy">{result}</p>}
      <button disabled={loading} className="mt-5 rounded-xl bg-aqua px-5 py-3 font-black text-navy">{loading ? "Submitting..." : "Submit quiz"}</button>
    </form>
  );
}
