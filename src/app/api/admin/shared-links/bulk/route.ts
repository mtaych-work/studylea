/**
 * Admin API to disable every active share link for one lesson or one learner in a single action.
 *
 * Change history:
 * - Created: admin-only POST with { scope: "lesson" | "user", id }. Only active links are disabled; expired links are not touched.
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

/**
 * Returns true when the current session belongs to an admin user.
 */
async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

/**
 * Admin-only bulk disable. Returns how many links were disabled.
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id || (body.scope !== "lesson" && body.scope !== "user")) {
      return NextResponse.json({ error: "scope must be 'lesson' or 'user' and id is required." }, { status: 400 });
    }

    const now = new Date();
    const where =
      body.scope === "lesson"
        ? { lessonId: id, expiresAt: { gt: now }, disabledAt: null }
        : { userId: id, expiresAt: { gt: now }, disabledAt: null };
    const result = await prisma.sharedLesson.updateMany({ where, data: { disabledAt: now } });
    return NextResponse.json({ disabled: result.count });
  } catch (error) {
    console.error("Bulk disable shared links error:", error);
    return NextResponse.json({ error: "Could not disable the shared links" }, { status: 500 });
  }
}
