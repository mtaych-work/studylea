import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";

export type UserDeletionSnapshot = {
  id?: string;
  email: string;
  studentId?: string | null;
  name?: string | null;
  password: string;
  role: string;
  mustChangePassword?: boolean;
  interests?: string;
  recommendationMode?: string;
  trialEndsAt?: string | null;
  sharesCreated?: number;
  termsAcceptedAt?: string | null;
  privacyAcceptedAt?: string | null;
};

export const USER_SNAPSHOT_SELECT = {
  id: true,
  email: true,
  studentId: true,
  name: true,
  password: true,
  role: true,
  mustChangePassword: true,
  interests: true,
  recommendationMode: true,
  trialEndsAt: true,
  sharesCreated: true,
  termsAcceptedAt: true,
  privacyAcceptedAt: true,
} as const;

export function pickUserDeletionSnapshot(user: {
  id: string;
  email: string;
  studentId: string | null;
  name: string | null;
  password: string;
  role: string;
  mustChangePassword: boolean;
  interests: string;
  recommendationMode: string;
  trialEndsAt: Date | null;
  sharesCreated: number;
  termsAcceptedAt: Date | null;
  privacyAcceptedAt: Date | null;
}): UserDeletionSnapshot {
  return {
    id: user.id,
    email: user.email,
    studentId: user.studentId,
    name: user.name,
    password: user.password,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    interests: user.interests,
    recommendationMode: user.recommendationMode,
    trialEndsAt: user.trialEndsAt ? user.trialEndsAt.toISOString() : null,
    sharesCreated: user.sharesCreated,
    termsAcceptedAt: user.termsAcceptedAt ? user.termsAcceptedAt.toISOString() : null,
    privacyAcceptedAt: user.privacyAcceptedAt ? user.privacyAcceptedAt.toISOString() : null,
  };
}

let ensured = false;

export async function ensureDeletionLogRoleColumn() {
  if (ensured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AccountDeletionLog" ADD COLUMN IF NOT EXISTS "role" TEXT;`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AccountDeletionLog" ADD COLUMN IF NOT EXISTS "snapshot" JSONB;`,
    );
    ensured = true;
  } catch {
    // Ignore if already exists or handled by schema push
  }
}

export async function recordAccountDeletions(
  entries: Array<{
    email: string;
    role: string;
    method: "ADMIN" | "SELF_SERVICE";
    snapshot?: UserDeletionSnapshot | null;
  }>,
) {
  if (entries.length === 0) return;
  await ensureDeletionLogRoleColumn();
  for (const entry of entries) {
    const id = crypto.randomUUID();
    const snapshotJson = entry.snapshot ? JSON.stringify(entry.snapshot) : null;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AccountDeletionLog" ("id", "email", "role", "method", "snapshot", "deletedAt") VALUES ($1, $2, $3, $4, $5::jsonb, NOW())`,
      id,
      entry.email,
      entry.role,
      entry.method,
      snapshotJson,
    );
  }
}

export async function listAccountDeletionLogs(): Promise<
  Array<{
    id: string;
    email: string | null;
    role: string | null;
    method: string;
    deletedAt: Date;
    hasSnapshot: boolean;
  }>
> {
  await ensureDeletionLogRoleColumn();
  return prisma.$queryRawUnsafe<
    Array<{
      id: string;
      email: string | null;
      role: string | null;
      method: string;
      deletedAt: Date;
      hasSnapshot: boolean;
    }>
  >(
    `SELECT "id", "email", "role", "method", "deletedAt", ("snapshot" IS NOT NULL) AS "hasSnapshot" FROM "AccountDeletionLog" ORDER BY "deletedAt" DESC`,
  );
}

const VALID_ROLES = new Set(["STUDENT", "TUTOR", "ADMIN"]);

export async function restoreAccountDeletionLogs(ids: string[]): Promise<{
  restoredFull: number;
  restoredBasic: number;
  skipped: Array<{ email: string; reason: string }>;
}> {
  await ensureDeletionLogRoleColumn();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      email: string | null;
      role: string | null;
      snapshot: UserDeletionSnapshot | null;
    }>
  >(
    `SELECT "id", "email", "role", "snapshot" FROM "AccountDeletionLog" WHERE "id" = ANY($1::text[])`,
    ids,
  );

  let restoredFull = 0;
  let restoredBasic = 0;
  const skipped: Array<{ email: string; reason: string }> = [];

  for (const row of rows) {
    const snap = row.snapshot && typeof row.snapshot === "object" ? row.snapshot : null;
    const targetEmail = (snap?.email || row.email || "").trim().toLowerCase();
    if (!targetEmail) {
      skipped.push({ email: "(unknown)", reason: "No email recorded" });
      continue;
    }

    const existing = await prisma.user.findUnique({
      where: { email: targetEmail },
      select: { id: true },
    });
    if (existing) {
      skipped.push({ email: targetEmail, reason: "An account with this email already exists" });
      continue;
    }

    if (snap && snap.password) {
      // Avoid collisions if original id or studentId is already in use
      const idTaken = snap.id
        ? await prisma.user.findUnique({ where: { id: snap.id }, select: { id: true } })
        : null;
      const studentIdTaken = snap.studentId
        ? await prisma.user.findUnique({ where: { studentId: snap.studentId }, select: { id: true } })
        : null;

      await prisma.user.create({
        data: {
          ...(!idTaken && snap.id ? { id: snap.id } : {}),
          email: targetEmail,
          studentId: studentIdTaken ? null : (snap.studentId ?? null),
          name: snap.name ?? null,
          password: snap.password,
          role: VALID_ROLES.has(snap.role) ? snap.role : "STUDENT",
          mustChangePassword: Boolean(snap.mustChangePassword),
          interests: typeof snap.interests === "string" ? snap.interests : "[]",
          recommendationMode:
            snap.recommendationMode === "RANDOM" ? "RANDOM" : "INTERESTS",
          trialEndsAt: snap.trialEndsAt ? new Date(snap.trialEndsAt) : null,
          sharesCreated: typeof snap.sharesCreated === "number" ? snap.sharesCreated : 0,
          termsAcceptedAt: snap.termsAcceptedAt ? new Date(snap.termsAcceptedAt) : null,
          privacyAcceptedAt: snap.privacyAcceptedAt ? new Date(snap.privacyAcceptedAt) : null,
        },
      });
      await prisma.$executeRawUnsafe(`DELETE FROM "AccountDeletionLog" WHERE "id" = $1`, row.id);
      restoredFull += 1;
    } else {
      // Legacy record without snapshot: recreate with temporary password "0123" and force change on login
      const passwordHash = await bcrypt.hash("0123", 10);
      const role = row.role && VALID_ROLES.has(row.role.toUpperCase()) ? row.role.toUpperCase() : "STUDENT";
      const fallbackName = targetEmail.split("@")[0] || "Restored User";
      await prisma.user.create({
        data: {
          email: targetEmail,
          name: fallbackName,
          password: passwordHash,
          role,
          mustChangePassword: true,
        },
      });
      await prisma.$executeRawUnsafe(`DELETE FROM "AccountDeletionLog" WHERE "id" = $1`, row.id);
      restoredBasic += 1;
    }
  }

  return { restoredFull, restoredBasic, skipped };
}
