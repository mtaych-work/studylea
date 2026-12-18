// Change history
// - 2026-12-17: Disabled tutor CSV import; importing student accounts is now handled by administrators.
// - 2026-12-17: Added duplicate student ID confirmation flow with overwrite or reject options.
// - 2026-12-17: Added CSV upload endpoint to create student accounts and enroll them in a tutor's classroom.

import { NextResponse } from "next/server";
import { getTutorSession } from "@/lib/tutor-classrooms";

/**
 * CSV student import is an administrator function. Tutors assign existing
 * student accounts to their classrooms instead of creating accounts in bulk.
 */
export async function POST() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  return NextResponse.json(
    { error: "CSV import is handled by an administrator. Ask an administrator to create or import student accounts, then assign them to your classroom." },
    { status: 403 },
  );
}
