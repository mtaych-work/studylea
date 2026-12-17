// Change history
// - 2026-12-17: Teacher lessons route now redirects to the classroom management console where lessons are created and assigned.

import { redirect } from "next/navigation";

export default function TeacherLessonsPage() {
  redirect("/teacher/classrooms/management");
}
