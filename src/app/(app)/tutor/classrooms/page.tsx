// Change history
// - 2026-12-17: Tutor classroom entry now opens the full classroom management console.

import { redirect } from "next/navigation";

export default function TutorClassroomsPage() {
  redirect("/tutor/classrooms/management");
}
