// Change history
// - 2026-12-17: Tutor lessons route now redirects to the classroom management console where lessons are created and assigned.

import { redirect } from "next/navigation";

export default function TutorLessonsPage() {
  redirect("/tutor/classrooms/management");
}
