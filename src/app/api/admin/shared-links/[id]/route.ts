/**
 * Admin API to disable or re-enable one shared link. Disabled links keep their row, so they can be enabled again.
 *
 * Change history:
 * - Created: admin-only PATCH with { disabled: boolean }. Expired links are deleted and return 410, so they cannot be re-enabled.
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
 * Admin-only toggle for one link. Returns 410 when the link has already expired.
 */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (typeof body.disabled !== "boolean") {
      return NextResponse.json({ error: "disabled must be true or false." }, { status: 400 });
    }

    const now = new Date();
    const link = await prisma.sharedLesson.findUnique({
      where: { id: params.id },
      select: { id: true, expiresAt: true },
    });
    if (!link) return NextResponse.json({ error: "Link not found" }, { status: 404 });
    if (link.expiresAt <= now) {
      await prisma.sharedLesson.deleteMany({ where: { id: link.id } });
      return NextResponse.json({ error: "This link has expired and cannot be changed." }, { status: 410 });
    }

    await prisma.sharedLesson.update({
      where: { id: link.id },
      data: { disabledAt: body.disabled ? now : null },
    });
    return NextResponse.json({ id: link.id, disabled: body.disabled });
  } catch (error) {
    console.error("Update shared link error:", error);
    return NextResponse.json({ error: "Could not update the shared link" }, { status: 500 });
  }
}
