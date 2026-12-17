/**
 * Admin API that lists lesson share links with the lesson and learner behind each one, plus lifetime counters.
 * The lesson and learner views are both built from this list on the admin page.
 *
 * Change history:
 * - Created: admin-only GET returning live links (active or disabled), lessons shared at least once, and learners who created links.
 * - Changed: each link includes its token so the admin page can open the shared page.
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { deleteExpiredSharedLessons } from "@/lib/lesson-sharing";

/**
 * Returns true when the current session belongs to an admin user.
 */
async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

/**
 * Admin-only list of live share links. Expired links are removed first, so they never appear here.
 * Lifetime counters come from Lesson.timesShared and User.sharesCreated, so they include deleted links.
 */
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const now = new Date();
    await deleteExpiredSharedLessons(now);

    const [links, lessons, learners] = await Promise.all([
      prisma.sharedLesson.findMany({
        where: { expiresAt: { gt: now } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          token: true,
          createdAt: true,
          expiresAt: true,
          disabledAt: true,
          viewCount: true,
          lastViewedAt: true,
          lesson: { select: { id: true, title: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.lesson.findMany({
        where: { timesShared: { gt: 0 } },
        orderBy: { title: "asc" },
        select: { id: true, title: true, timesShared: true },
      }),
      prisma.user.findMany({
        where: { sharesCreated: { gt: 0 } },
        orderBy: { email: "asc" },
        select: { id: true, name: true, email: true, sharesCreated: true },
      }),
    ]);

    return NextResponse.json({
      links: links.map((link) => ({
        id: link.id,
        token: link.token,
        createdAt: link.createdAt,
        expiresAt: link.expiresAt,
        disabled: link.disabledAt !== null,
        viewCount: link.viewCount,
        lastViewedAt: link.lastViewedAt,
        lesson: link.lesson,
        user: link.user,
      })),
      lessons,
      learners,
    });
  } catch (error) {
    console.error("List shared links error:", error);
    return NextResponse.json({ error: "Could not load shared links" }, { status: 500 });
  }
}
