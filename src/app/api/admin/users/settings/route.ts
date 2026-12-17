import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession, DEFAULT_TRIAL_DAYS } from "@/lib/account-access";

async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 }, select: { trialDays: true } });
  return NextResponse.json({ trialDays: settings ? settings.trialDays : DEFAULT_TRIAL_DAYS });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const trialDays = body.trialDays === null ? null : Number(body.trialDays);
    if (trialDays !== null && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 3650)) {
      return NextResponse.json({ error: "Choose unlimited access or a duration from 1 to 3,650 days." }, { status: 400 });
    }
    const settings = await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, trialDays },
      update: { trialDays },
      select: { trialDays: true },
    });
    return NextResponse.json({ trialDays: settings.trialDays });
  } catch (error) {
    console.error("Save trial settings error:", error);
    return NextResponse.json({ error: "Could not save the new account trial setting" }, { status: 500 });
  }
}
