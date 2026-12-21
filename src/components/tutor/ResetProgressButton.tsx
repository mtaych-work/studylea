"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";

export default function ResetProgressButton({
  classroomId,
  classroomName,
}: {
  classroomId: string;
  classroomName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleReset(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(
      `Reset ALL student lesson progress and quiz attempts for "${classroomName}"?\n\nThis cannot be undone.`,
    );
    if (!ok) return;

    setBusy(true);
    try {
      const res = await fetch(`/api/tutor/classrooms/${classroomId}/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "progress" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not reset student progress.");
      const totalQuiz =
        (data.deletedLessonQuizAttempts ?? 0) +
        (data.deletedClassroomQuizAttempts ?? 0) +
        (data.deletedCustomQuizAttempts ?? 0);
      window.alert(
        `Reset student progress for "${classroomName}".\nCleared ${data.deletedProgress ?? 0} lesson progress record${data.deletedProgress === 1 ? "" : "s"} and ${totalQuiz} quiz attempt${totalQuiz === 1 ? "" : "s"}.`,
      );
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not reset student progress.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={(e) => void handleReset(e)}
      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-400/35 dark:bg-rose-400/10 dark:text-rose-200 dark:hover:bg-rose-400/20"
    >
      <RotateCcw className="h-3.5 w-3.5" />
      {busy ? "Resetting…" : "Reset Progress"}
    </button>
  );
}
