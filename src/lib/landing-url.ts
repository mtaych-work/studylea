import prisma from "@/lib/prisma";

let ensured = false;

async function ensureLandingPageUrlColumn() {
  if (ensured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "landingPageUrl" TEXT NOT NULL DEFAULT '/';`,
    );
    ensured = true;
  } catch {
    // Ignore if table doesn't exist yet or column already exists
  }
}

export async function getLandingPageUrl(): Promise<string> {
  try {
    await ensureLandingPageUrlColumn();
    const rows = await prisma.$queryRawUnsafe<
      Array<{ websiteUrl?: string | null; landingPageUrl: string | null }>
    >(`SELECT "websiteUrl", "landingPageUrl" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`);
    const value = rows[0]?.websiteUrl?.trim() || rows[0]?.landingPageUrl?.trim();
    return value || "/";
  } catch {
    try {
      const rows = await prisma.$queryRawUnsafe<Array<{ landingPageUrl: string | null }>>(
        `SELECT "landingPageUrl" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`,
      );
      const value = rows[0]?.landingPageUrl?.trim();
      return value || "/";
    } catch {
      return "/";
    }
  }
}

export async function saveLandingPageUrl(landingPageUrl: string): Promise<string> {
  await ensureLandingPageUrlColumn();
  const clean = landingPageUrl.trim() || "/";
  await prisma.appSettings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  await prisma.$executeRawUnsafe(
    `UPDATE "AppSettings" SET "landingPageUrl" = $1, "updatedAt" = NOW() WHERE "id" = 1`,
    clean,
  );
  return clean;
}
