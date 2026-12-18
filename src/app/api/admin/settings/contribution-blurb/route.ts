/**
 * Change history:
 * - Created: contribution blurb settings API (admin PUT, admin GET).
 * - Changed: GET is now public (no auth) and returns only the non-sensitive blurb settings,
 *   so the login page can read them before a user signs in. PUT remains admin-only.
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

// The contribution blurb settings are read from the database at request time
// (the admin can update them via PUT), so this route must not be statically prerendered.
export const dynamic = "force-dynamic";

/**
 * Returns true when the current session belongs to an admin user.
 */
async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

/**
 * Public read of the contribution blurb settings (enabled, intervalDays, chance).
 * These values are not sensitive, and the login page needs them before sign-in.
 */
export async function GET() {
  const settings = await prisma.appSettings.findUnique({
    where: { id: 1 },
    select: {
      contributionBlurbEnabled: true,
      contributionBlurbIntervalDays: true,
      contributionBlurbChance: true,
    },
  });
  return NextResponse.json({
    enabled: settings?.contributionBlurbEnabled ?? true,
    intervalDays: settings?.contributionBlurbIntervalDays ?? 7,
    chance: settings?.contributionBlurbChance ?? 30,
  });
}

/**
 * Admin-only update of the contribution blurb settings.
 * Validates interval (1-365 days) and chance (0-100%) before saving.
 */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const enabled = body.enabled === true;
    const intervalDays = Number(body.intervalDays);
    const chance = Number(body.chance);

    if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 365) {
      return NextResponse.json({ error: "Interval must be an integer from 1 to 365 days." }, { status: 400 });
    }
    if (!Number.isInteger(chance) || chance < 0 || chance > 100) {
      return NextResponse.json({ error: "Chance must be an integer from 0 to 100." }, { status: 400 });
    }

    const settings = await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, contributionBlurbEnabled: enabled, contributionBlurbIntervalDays: intervalDays, contributionBlurbChance: chance },
      update: { contributionBlurbEnabled: enabled, contributionBlurbIntervalDays: intervalDays, contributionBlurbChance: chance },
      select: { contributionBlurbEnabled: true, contributionBlurbIntervalDays: true, contributionBlurbChance: true },
    });
    return NextResponse.json({
      enabled: settings.contributionBlurbEnabled,
      intervalDays: settings.contributionBlurbIntervalDays,
      chance: settings.contributionBlurbChance,
    });
  } catch (error) {
    console.error("Save contribution blurb settings error:", error);
    return NextResponse.json({ error: "Could not save contribution blurb settings" }, { status: 500 });
  }
}