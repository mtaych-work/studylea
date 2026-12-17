// Change history
// - 2026-12-17: Teacher classroom entry now opens the full classroom management console.

import { redirect } from "next/navigation";

export default function TeacherClassroomsPage() {
  redirect("/teacher/classrooms/management");
}
