import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { extractValidPreferencePatch, normalizeUserPreferences } from "@/lib/theme";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { preferences: true },
  });

  return NextResponse.json({
    preferences: normalizeUserPreferences(user?.preferences),
  });
}

export async function PUT(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const patch = extractValidPreferencePatch(body);

    const existing = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    });

    const current = normalizeUserPreferences(existing?.preferences);
    const next = { ...current, ...patch };

    await prisma.user.update({
      where: { id: session.user.id },
      data: { preferences: next as Prisma.InputJsonValue },
    });

    return NextResponse.json({ preferences: next });
  } catch (error) {
    console.error("Update user preferences error:", error);
    return NextResponse.json({ error: "Could not save display preferences" }, { status: 500 });
  }
}
