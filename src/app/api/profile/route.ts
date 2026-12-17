import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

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

  const [user, categories] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, studentId: true, role: true, interests: true, recommendationMode: true, trialEndsAt: true },
    }),
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, _count: { select: { lessons: true } } },
    }),
  ]);

  return NextResponse.json({
    profile: user ? { ...user, interests: parseInterests(user.interests) } : null,
    categories,
  });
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
    const categories = await prisma.category.findMany({
      where: { id: { in: submittedInterests } },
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
