/*
 * Change history
 * - 2026-12-14: Moved the shared lesson view to src/components/LessonView.tsx so route modules export only Next.js page fields.
 */
"use client";

import LessonView from "@/components/LessonView";

export default function LessonPage({ params }: { params: { key: string } }) {
  return <LessonView params={params} />;
}
