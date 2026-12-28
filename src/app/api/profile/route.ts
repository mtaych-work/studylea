// Change history
// - 2026-12-23: Scoped feed-tuning topics, lesson counts, and saved preferences to lessons visible to the signed-in role (students: active-classroom assigned; tutors: own lessons; admins: published).
// - 2026-12-18: Added authenticated profile read/update endpoints for feed preferences.
import { getActiveSession } from "@/lib/account-access";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { normalizeUserPreferences } from "@/lib/theme";

function parseInterests(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const lessonWhere = visibleLessonsWhereForSession(session);
  const [user, categories] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, studentId: true, role: true, interests: true, recommendationMode: true, preferences: true, trialEndsAt: true },
    }),
    prisma.category.findMany({
      where: { lessons: { some: lessonWhere } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { lessons: { where: lessonWhere } } },
      },
    }),
  ]);

  const visibleCategoryIds = new Set(categories.map((category) => category.id));
  const profile = user
    ? {
        ...user,
        interests: parseInterests(user.interests).filter((id) => visibleCategoryIds.has(id)),
        preferences: normalizeUserPreferences(user.preferences),
      }
    : null;

  return NextResponse.json({ profile, categories });
}

export async function PUT(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const recommendationMode = body.recommendationMode === "RANDOM" ? "RANDOM" : "INTERESTS";
    const submittedInterests: string[] = Array.isArray(body.interests)
      ? body.interests.filter((item: unknown, index: number, values: unknown[]): item is string =>
          typeof item === "string" && values.indexOf(item) === index,
        )
      : [];
    const lessonWhere = visibleLessonsWhereForSession(session);
    const categories = await prisma.category.findMany({
      where: { id: { in: submittedInterests }, lessons: { some: lessonWhere } },
      select: { id: true },
    });
    const interests = categories.map((category) => category.id);

    const profile = await prisma.user.update({
      where: { id: session.user.id },
      data: { interests: JSON.stringify(interests), recommendationMode },
      select: { interests: true, recommendationMode: true },
    });

    return NextResponse.json({
      profile: { ...profile, interests: parseInterests(profile.interests) },
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json({ error: "Could not save your preferences" }, { status: 500 });
  }
}
