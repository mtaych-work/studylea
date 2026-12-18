// Change history
// - 2026-12-17: Created module-scoped Suggest a course page inside each student module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import CourseRequestForm from "@/app/(app)/dashboard/CourseRequestForm";
import { ModuleShell } from "@/components/ModuleShell";
import { getActiveStudentModule } from "@/lib/student-modules";

/**
 * Module-scoped Suggest a course space.
 * Reuses the learner course request form with the current module shown as context.
 */
export default async function ModuleCourseRequestPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (session.user.role?.toUpperCase() === "ADMIN") redirect("/dashboard");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  return (
    <ModuleShell classroom={classroom} active="course-request">
      <div className="mb-6">
        <h1 className="text-3xl font-black tracking-tight text-gray-900 dark:text-white">Suggest a course</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          Request a course related to <strong>{classroom.name}</strong>{classroom.subject.trim() ? ` (${classroom.subject})` : ""}. You can follow your request status in <Link href="/profile" className="font-semibold text-violet-700 underline dark:text-violet-300">Profile</Link>.
        </p>
      </div>
      <CourseRequestForm moduleName={classroom.name} moduleCode={classroom.subject} />
    </ModuleShell>
  );
}
