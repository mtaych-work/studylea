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
let intervalColumnEnsured = false;

async function ensureBlurbColumns() {
  if (intervalColumnEnsured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "voluntaryContributionEnabled" BOOLEAN NOT NULL DEFAULT false;`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ALTER COLUMN "contributionBlurbIntervalDays" TYPE DOUBLE PRECISION USING "contributionBlurbIntervalDays"::double precision;`,
    );
    intervalColumnEnsured = true;
  } catch {
    // Ignore if already updated or table doesn't exist yet
  }
}

export async function GET() {
  try {
    await ensureBlurbColumns();
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        voluntaryContributionEnabled: boolean | null;
        contributionBlurbEnabled: boolean | null;
        contributionBlurbIntervalDays: number | null;
        contributionBlurbChance: number | null;
      }>
    >(
      `SELECT "voluntaryContributionEnabled", "contributionBlurbEnabled", "contributionBlurbIntervalDays", "contributionBlurbChance" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`,
    );
    const row = rows[0];
    return NextResponse.json({
      voluntaryContributionEnabled: row?.voluntaryContributionEnabled ?? false,
      enabled: row?.contributionBlurbEnabled ?? true,
      intervalDays: row?.contributionBlurbIntervalDays ?? 7,
      chance: row?.contributionBlurbChance ?? 30,
    });
  } catch {
    return NextResponse.json({
      voluntaryContributionEnabled: false,
      enabled: true,
      intervalDays: 7,
      chance: 30,
    });
  }
}

/**
 * Admin-only update of the voluntary contribution & login blurb settings.
 * Validates interval (0-365 days, decimals allowed) and chance (0-100%) before saving.
 */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const voluntaryContributionEnabled = body.voluntaryContributionEnabled === true;
    const enabled = body.enabled === true;
    const intervalDays = Number(body.intervalDays);
    const chance = Number(body.chance);

    if (!Number.isFinite(intervalDays) || intervalDays < 0 || intervalDays > 365) {
      return NextResponse.json({ error: "Interval must be a number from 0 to 365 days." }, { status: 400 });
    }
    if (!Number.isInteger(chance) || chance < 0 || chance > 100) {
      return NextResponse.json({ error: "Chance must be an integer from 0 to 100." }, { status: 400 });
    }

    await ensureBlurbColumns();
    await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, contributionBlurbEnabled: enabled, contributionBlurbIntervalDays: Math.round(intervalDays), contributionBlurbChance: chance },
      update: { contributionBlurbEnabled: enabled, contributionBlurbChance: chance },
    });
    await prisma.$executeRawUnsafe(
      `UPDATE "AppSettings" SET "voluntaryContributionEnabled" = $1, "contributionBlurbIntervalDays" = $2, "updatedAt" = NOW() WHERE "id" = 1`,
      voluntaryContributionEnabled,
      intervalDays,
    );
    return NextResponse.json({
      voluntaryContributionEnabled,
      enabled,
      intervalDays,
      chance,
    });
  } catch (error) {
    console.error("Save contribution blurb settings error:", error);
    return NextResponse.json({ error: "Could not save contribution blurb settings" }, { status: 500 });
  }
}