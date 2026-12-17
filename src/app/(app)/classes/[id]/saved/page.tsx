// Change history
// - 2026-12-17: Created module-scoped Saved lessons page showing bookmarked lessons from this module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { Bookmark } from "lucide-react";
import SavedLessons from "@/components/SavedLessons";
import { ModuleShell } from "@/components/ModuleShell";
import { getActiveStudentModule, getModuleLessonCards } from "@/lib/student-modules";

/**
 * Module-scoped Saved lessons space.
 * Reuses the SavedLessons shelf with only lessons assigned to this module.
 */
export default async function ModuleSavedPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  const moduleLessons = await getModuleLessonCards(params.id);
  const lessonCards = moduleLessons.map(({ categoryId: _categoryId, order: _order, ...lesson }) => lesson);

  return (
    <ModuleShell classroom={classroom} active="saved">
      <div className="mb-6">
        <p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
          <Bookmark className="h-4 w-4" /> {classroom.name}
        </p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Saved lessons</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          Bookmarked lessons assigned to this module appear here.
        </p>
      </div>
      <SavedLessons
        userId={session.user.id}
        lessons={lessonCards}
        moduleId={classroom.id}
        title="Saved in this module"
      />
    </ModuleShell>
  );
}
