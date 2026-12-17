// Change history
// - 2026-12-17: Added teacher page for managing a single classroom's student list.

"use client";

import ClassroomStudentsManager from "@/components/teacher/ClassroomStudentsManager";

export default function ClassroomStudentsPage({ params }: { params: { id: string } }) {
  return <ClassroomStudentsManager classroomId={params.id} />;
}
