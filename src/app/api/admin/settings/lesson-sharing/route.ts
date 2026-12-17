/**
 * Admin API for lesson sharing settings: on/off switch, link lifetime in days, and active links per learner.
 *
 * Change history:
 * - Created: admin-only GET and PUT for the lesson sharing settings, with validation (1-30 days, 1-50 links).
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { getLessonShareSettings } from "@/lib/lesson-sharing";

/**
 * Returns true when the current session belongs to an admin user.
 */
async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

/**
 * Admin-only read of the lesson sharing settings.
 */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getLessonShareSettings());
}

/**
 * Admin-only update of the lesson sharing settings.
 * Days must be 1-30 and the per-learner limit must be 1-50.
 */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const enabled = body.enabled === true;
    const days = Number(body.days);
    const limitPerUser = Number(body.limitPerUser);

    if (!Number.isInteger(days) || days < 1 || days > 30) {
      return NextResponse.json({ error: "Link lifetime must be an integer from 1 to 30 days." }, { status: 400 });
    }
    if (!Number.isInteger(limitPerUser) || limitPerUser < 1 || limitPerUser > 50) {
      return NextResponse.json({ error: "Shares per learner must be an integer from 1 to 50." }, { status: 400 });
    }

    const data = { lessonShareEnabled: enabled, lessonShareDays: days, lessonShareLimitPerUser: limitPerUser };
    await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });
    return NextResponse.json({ enabled, days, limitPerUser });
  } catch (error) {
    console.error("Save lesson sharing settings error:", error);
    return NextResponse.json({ error: "Could not save lesson sharing settings" }, { status: 500 });
  }
}
