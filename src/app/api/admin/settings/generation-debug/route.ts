/**
 * Admin API for generation prompt console debugging.
 *
 * Change history:
 * - 2026-12-15: Added opt-in server-console prompt and response logging for generation and enhancement model calls.
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

async function isAdmin(): Promise<boolean> {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const settings = await prisma.appSettings.findUnique({
      where: { id: 1 },
      select: { debugGenerationPrompts: true },
    });
    return NextResponse.json({ enabled: settings?.debugGenerationPrompts === true });
  } catch (error) {
    console.error("Load generation debug settings error:", error);
    return NextResponse.json({ error: "Generation debug settings are unavailable. Apply database migrations and try again." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const enabled = body.enabled === true;
    await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, debugGenerationPrompts: enabled },
      update: { debugGenerationPrompts: enabled },
    });
    return NextResponse.json({ enabled });
  } catch (error) {
    console.error("Save generation debug settings error:", error);
    return NextResponse.json({ error: "Could not save generation debug settings" }, { status: 500 });
  }
}
