// Change history
// - 2026-12-17: Disabled teacher CSV import; importing student accounts is now handled by administrators.
// - 2026-12-17: Added duplicate student ID confirmation flow with overwrite or reject options.
// - 2026-12-17: Added CSV upload endpoint to create student accounts and enroll them in a teacher's classroom.

import { NextResponse } from "next/server";
import { getTeacherSession } from "@/lib/teacher-classrooms";

/**
 * CSV student import is an administrator function. Teachers assign existing
 * student accounts to their classrooms instead of creating accounts in bulk.
 */
export async function POST() {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  return NextResponse.json(
    { error: "CSV import is handled by an administrator. Ask an administrator to create or import student accounts, then assign them to your classroom." },
    { status: 403 },
  );
}
