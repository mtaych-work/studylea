import prisma from "@/lib/prisma";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/tutor-classrooms";

let ensured = false;

export async function ensureDefaultPasswordColumn() {
  if (ensured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "defaultPassword" TEXT NOT NULL DEFAULT '00000';`,
    );
    ensured = true;
  } catch {
    // Ignore if already exists or handled by schema push
  }
}

export async function getDefaultPassword(): Promise<string> {
  await ensureDefaultPasswordColumn();
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ defaultPassword: string | null }>>(
      `SELECT "defaultPassword" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`,
    );
    const val = rows[0]?.defaultPassword?.trim();
    return val && val.length >= 4 ? val : DEFAULT_STUDENT_PASSWORD;
  } catch {
    return DEFAULT_STUDENT_PASSWORD;
  }
}

export async function setDefaultPassword(nextPassword: string): Promise<string> {
  await ensureDefaultPasswordColumn();
  const clean = nextPassword.trim();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "AppSettings" ("id", "defaultPassword", "updatedAt") VALUES (1, $1, NOW())
     ON CONFLICT ("id") DO UPDATE SET "defaultPassword" = EXCLUDED."defaultPassword", "updatedAt" = NOW()`,
    clean,
  );
  return clean;
}
