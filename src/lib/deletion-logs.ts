import prisma from "@/lib/prisma";

let ensured = false;

export async function ensureDeletionLogRoleColumn() {
  if (ensured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AccountDeletionLog" ADD COLUMN IF NOT EXISTS "role" TEXT;`,
    );
    ensured = true;
  } catch {
    // Ignore if already exists or handled by schema push
  }
}

export async function recordAccountDeletions(
  entries: Array<{ email: string; role: string; method: "ADMIN" | "SELF_SERVICE" }>,
) {
  if (entries.length === 0) return;
  await ensureDeletionLogRoleColumn();
  for (const entry of entries) {
    const id = crypto.randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AccountDeletionLog" ("id", "email", "role", "method", "deletedAt") VALUES ($1, $2, $3, $4, NOW())`,
      id,
      entry.email,
      entry.role,
      entry.method,
    );
  }
}

export async function listAccountDeletionLogs(): Promise<
  Array<{ id: string; email: string | null; role: string | null; method: string; deletedAt: Date }>
> {
  await ensureDeletionLogRoleColumn();
  return prisma.$queryRawUnsafe<
    Array<{ id: string; email: string | null; role: string | null; method: string; deletedAt: Date }>
  >(`SELECT "id", "email", "role", "method", "deletedAt" FROM "AccountDeletionLog" ORDER BY "deletedAt" DESC`);
}
