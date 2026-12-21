import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession, DEFAULT_TRIAL_DAYS } from "@/lib/account-access";
import { getDefaultPassword, setDefaultPassword } from "@/lib/default-password";

async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [settings, defaultPassword] = await Promise.all([
    prisma.appSettings.findUnique({ where: { id: 1 }, select: { trialDays: true } }),
    getDefaultPassword(),
  ]);
  return NextResponse.json({
    trialDays: settings ? settings.trialDays : DEFAULT_TRIAL_DAYS,
    defaultPassword,
  });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    let trialDays: number | null | undefined;
    if (Object.prototype.hasOwnProperty.call(body, "trialDays")) {
      trialDays = body.trialDays === null ? null : Number(body.trialDays);
      if (trialDays !== null && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 3650)) {
        return NextResponse.json(
          { error: "Choose unlimited access or a duration from 1 to 3,650 days." },
          { status: 400 },
        );
      }
    }

    let nextDefaultPassword: string | undefined;
    if (Object.prototype.hasOwnProperty.call(body, "defaultPassword")) {
      if (typeof body.defaultPassword !== "string") {
        return NextResponse.json({ error: "Default password must be text." }, { status: 400 });
      }
      const trimmed = body.defaultPassword.trim();
      if (trimmed.length < 4 || trimmed.length > 100) {
        return NextResponse.json(
          { error: "Default password must be between 4 and 100 characters." },
          { status: 400 },
        );
      }
      nextDefaultPassword = trimmed;
    }

    if (trialDays !== undefined) {
      await prisma.appSettings.upsert({
        where: { id: 1 },
        create: { id: 1, trialDays },
        update: { trialDays },
        select: { trialDays: true },
      });
    }

    if (nextDefaultPassword !== undefined) {
      await setDefaultPassword(nextDefaultPassword);
    }

    const [settings, defaultPassword] = await Promise.all([
      prisma.appSettings.findUnique({ where: { id: 1 }, select: { trialDays: true } }),
      getDefaultPassword(),
    ]);

    return NextResponse.json({
      trialDays: settings ? settings.trialDays : DEFAULT_TRIAL_DAYS,
      defaultPassword,
    });
  } catch (error) {
    console.error("Save user settings error:", error);
    return NextResponse.json({ error: "Could not save the new account settings." }, { status: 500 });
  }
}
