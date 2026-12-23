// Change history
// - 2026-12-23: Included student name and student ID from saved deletion snapshots in the records listing for sortable columns and search/filtering.
// - 2026-12-23: Added classroom-tagged vs activity dependency breakdowns, transactional account moves into Deletion Records, and explicit snapshot deletion reporting so student classroom memberships, progress, coins, and activity records are preserved and purged together.
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getDefaultPassword } from "@/lib/default-password";

export type UserDeletionDependents = {
  // Owned top-level resources
  classrooms?: Record<string, unknown>[];
  subjects?: Record<string, unknown>[];
  classroomMembers?: Record<string, unknown>[];
  classMembers?: Record<string, unknown>[];
  classroomLessons?: Record<string, unknown>[];
  questionBanks?: Record<string, unknown>[];
  questions?: Record<string, unknown>[];
  classroomQuestionBanks?: Record<string, unknown>[];
  quizzes?: Record<string, unknown>[];
  quizQuestionBanks?: Record<string, unknown>[];
  classroomQuizzes?: Record<string, unknown>[];
  flashCardDecks?: Record<string, unknown>[];
  flashCardQuestionBanks?: Record<string, unknown>[];
  classroomFlashCards?: Record<string, unknown>[];
  studyGroups?: Record<string, unknown>[];
  studyGroupMembers?: Record<string, unknown>[];
  // User activity & personal records
  progress?: Record<string, unknown>[];
  quizAttempts?: Record<string, unknown>[];
  challengeAttempts?: Record<string, unknown>[];
  courseSubmissions?: Record<string, unknown>[];
  generationJobs?: Record<string, unknown>[];
  savedLessons?: Record<string, unknown>[];
  sharedLessons?: Record<string, unknown>[];
  classroomQuizAttempts?: Record<string, unknown>[];
  questionGenDrafts?: Record<string, unknown>[];
  studentCustomQuizzes?: Record<string, unknown>[];
  customQuizAttempts?: Record<string, unknown>[];
  flashCardAttempts?: Record<string, unknown>[];
  coinTransactions?: Record<string, unknown>[];
  sharedLLMProviders?: Record<string, unknown>[];
  tutorLLMProviderSettings?: Record<string, unknown>[];
  tutorLLMRoleAssignments?: Record<string, unknown>[];
};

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
  dependents?: UserDeletionDependents;
  dependentCount?: number;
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

function serializeRows(rows: unknown[]): Record<string, unknown>[] {
  return JSON.parse(JSON.stringify(rows)) as Record<string, unknown>[];
}

export type LinkedRecordsSummary = {
  total: number;
  counts: Record<string, number>;
  /** Records that still tie the account to a classroom (ClassroomMember) or class roster (ClassMember). */
  classroomAssignmentCount: number;
  classroomMembershipCount: number;
  classRosterCount: number;
  /** Learner activity and personal records such as coins, progress, attempts, and saved lessons. */
  activityRecordCount: number;
  /** Top-level resources owned by a tutor/admin such as classrooms, quizzes, and question banks. */
  ownedRecordCount: number;
  classroomCounts: Record<string, number>;
  activityCounts: Record<string, number>;
  ownedCounts: Record<string, number>;
};

const CLASSROOM_DEPENDENCY_KEYS = new Set(["classroomMembers", "classMembers"]);
const OWNED_DEPENDENCY_KEYS = new Set([
  "classrooms",
  "questionBanks",
  "quizzes",
  "flashCardDecks",
  "studyGroups",
]);

export async function getUserLinkedRecordsSummary(userId: string): Promise<LinkedRecordsSummary> {
  const [
    classrooms,
    questionBanks,
    quizzes,
    flashCardDecks,
    classMembers,
    classroomMembers,
    progress,
    quizAttempts,
    classroomQuizAttempts,
    flashCardAttempts,
    coinTransactions,
    savedLessons,
    sharedLessons,
    studyGroups,
    studyGroupMembers,
    studentCustomQuizzes,
    customQuizAttempts,
    questionGenDrafts,
    tutorLLMProviderSettings,
    tutorLLMRoleAssignments,
    sharedLLMProviders,
    challengeAttempts,
    courseSubmissions,
    generationJobs,
  ] = await Promise.all([
    prisma.classroom.count({ where: { createdById: userId } }),
    prisma.questionBank.count({ where: { createdById: userId } }),
    prisma.quiz.count({ where: { createdById: userId } }),
    prisma.flashCardDeck.count({ where: { createdById: userId } }),
    prisma.classMember.count({ where: { userId } }),
    prisma.classroomMember.count({ where: { userId } }),
    prisma.progress.count({ where: { userId } }),
    prisma.quizAttempt.count({ where: { userId } }),
    prisma.classroomQuizAttempt.count({ where: { userId } }),
    prisma.flashCardAttempt.count({ where: { userId } }),
    prisma.coinTransaction.count({ where: { userId } }),
    prisma.savedLesson.count({ where: { userId } }),
    prisma.sharedLesson.count({ where: { userId } }),
    prisma.studyGroup.count({ where: { createdById: userId } }),
    prisma.studyGroupMember.count({ where: { userId } }),
    prisma.studentCustomQuiz.count({ where: { userId } }),
    prisma.studentCustomQuizAttempt.count({ where: { userId } }),
    prisma.questionGenerationDraft.count({ where: { createdById: userId } }),
    prisma.tutorLLMProviderSettings.count({ where: { userId } }),
    prisma.tutorLLMRoleAssignment.count({ where: { userId } }),
    prisma.lLMProviderShareUser.count({ where: { userId } }),
    prisma.challengeAttempt.count({ where: { userId } }),
    prisma.courseSubmission.count({ where: { userId } }),
    prisma.generationJob.count({ where: { userId } }),
  ]);

  const raw: Record<string, number> = {
    classrooms,
    questionBanks,
    quizzes,
    flashCardDecks,
    classMembers,
    classroomMembers,
    progress,
    quizAttempts,
    classroomQuizAttempts,
    flashCardAttempts,
    coinTransactions,
    savedLessons,
    sharedLessons,
    studyGroups,
    studyGroupMembers,
    studentCustomQuizzes,
    customQuizAttempts,
    questionGenDrafts,
    tutorLLMProviderSettings,
    tutorLLMRoleAssignments,
    sharedLLMProviders,
    challengeAttempts,
    courseSubmissions,
    generationJobs,
  };

  const counts: Record<string, number> = {};
  const classroomCounts: Record<string, number> = {};
  const activityCounts: Record<string, number> = {};
  const ownedCounts: Record<string, number> = {};
  let total = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (v > 0) {
      counts[k] = v;
      total += v;
      if (CLASSROOM_DEPENDENCY_KEYS.has(k)) classroomCounts[k] = v;
      else if (OWNED_DEPENDENCY_KEYS.has(k)) ownedCounts[k] = v;
      else activityCounts[k] = v;
    }
  }
  const sumCounts = (values: Record<string, number>) =>
    Object.values(values).reduce((sum, value) => sum + value, 0);
  return {
    total,
    counts,
    classroomAssignmentCount: sumCounts(classroomCounts),
    classroomMembershipCount: raw.classroomMembers,
    classRosterCount: raw.classMembers,
    activityRecordCount: sumCounts(activityCounts),
    ownedRecordCount: sumCounts(ownedCounts),
    classroomCounts,
    activityCounts,
    ownedCounts,
  };
}

/** Builds a consistent 409 confirmation payload when deleting an account with classroom/activity dependencies. */
export function buildDeletionDependencyPrompt(linked: LinkedRecordsSummary, subject = "This user") {
  const parts: string[] = [];
  if (linked.classroomAssignmentCount > 0) {
    parts.push(`still tagged to ${linked.classroomAssignmentCount} classroom/class record(s)`);
  }
  if (linked.activityRecordCount > 0) {
    parts.push(`has ${linked.activityRecordCount} activity record(s) such as coins, progress, attempts, and saved lessons`);
  }
  if (linked.ownedRecordCount > 0) {
    parts.push(`owns ${linked.ownedRecordCount} classroom/content resource record(s)`);
  }
  return {
    requiresConfirm: true,
    hasClassroomAssignments: linked.classroomAssignmentCount > 0,
    classroomAssignmentCount: linked.classroomAssignmentCount,
    classroomMembershipCount: linked.classroomMembershipCount,
    classRosterCount: linked.classRosterCount,
    activityRecordCount: linked.activityRecordCount,
    ownedRecordCount: linked.ownedRecordCount,
    classroomRecords: linked.classroomCounts,
    activityRecords: linked.activityCounts,
    ownedRecords: linked.ownedCounts,
    error: `${subject} is ${parts.join(" and ") || `still linked to ${linked.total} record(s) in other tables`}.`,
    totalLinked: linked.total,
    linkedRecords: linked.counts,
  };
}

/**
 * Captures a complete snapshot of a User row plus all dependent/owned records
 * so that deleting and later restoring preserves the user's data.
 */
export async function captureUserDeletionSnapshot(userId: string): Promise<UserDeletionSnapshot | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_SNAPSHOT_SELECT,
  });
  if (!user) return null;

  const classrooms = await prisma.classroom.findMany({ where: { createdById: userId } });
  const classroomIds = classrooms.map((c) => c.id);

  const questionBanks = await prisma.questionBank.findMany({ where: { createdById: userId } });
  const bankIds = questionBanks.map((b) => b.id);

  const quizzes = await prisma.quiz.findMany({ where: { createdById: userId } });
  const quizIds = quizzes.map((q) => q.id);

  const flashCardDecks = await prisma.flashCardDeck.findMany({ where: { createdById: userId } });
  const deckIds = flashCardDecks.map((d) => d.id);

  const ownedGroups = await prisma.studyGroup.findMany({
    where: {
      OR: [
        { createdById: userId },
        ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : []),
      ],
    },
  });
  const groupIds = ownedGroups.map((g) => g.id);

  const studentCustomQuizzes = await prisma.studentCustomQuiz.findMany({
    where: {
      OR: [
        { userId },
        ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : []),
      ],
    },
  });
  const customQuizIds = studentCustomQuizzes.map((q) => q.id);

  const [
    subjects,
    classroomMembers,
    classMembers,
    classroomLessons,
    questions,
    classroomQuestionBanks,
    quizQuestionBanks,
    classroomQuizzes,
    flashCardQuestionBanks,
    classroomFlashCards,
    studyGroupMembers,
    progress,
    quizAttempts,
    challengeAttempts,
    courseSubmissions,
    generationJobs,
    savedLessons,
    sharedLessons,
    classroomQuizAttempts,
    questionGenDrafts,
    customQuizAttempts,
    flashCardAttempts,
    coinTransactions,
    sharedLLMProviders,
    tutorLLMProviderSettings,
    tutorLLMRoleAssignments,
  ] = await Promise.all([
    classroomIds.length > 0 ? prisma.subject.findMany({ where: { classroomId: { in: classroomIds } } }) : [],
    prisma.classroomMember.findMany({
      where: {
        OR: [{ userId }, ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : [])],
      },
    }),
    prisma.classMember.findMany({ where: { userId } }),
    classroomIds.length > 0 ? prisma.classroomLesson.findMany({ where: { classroomId: { in: classroomIds } } }) : [],
    bankIds.length > 0 ? prisma.question.findMany({ where: { questionBankId: { in: bankIds } } }) : [],
    classroomIds.length > 0 || bankIds.length > 0
      ? prisma.classroomQuestionBank.findMany({
          where: {
            OR: [
              ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : []),
              ...(bankIds.length > 0 ? [{ questionBankId: { in: bankIds } }] : []),
            ],
          },
        })
      : [],
    quizIds.length > 0 || bankIds.length > 0
      ? prisma.quizQuestionBank.findMany({
          where: {
            OR: [
              ...(quizIds.length > 0 ? [{ quizId: { in: quizIds } }] : []),
              ...(bankIds.length > 0 ? [{ questionBankId: { in: bankIds } }] : []),
            ],
          },
        })
      : [],
    classroomIds.length > 0 || quizIds.length > 0
      ? prisma.classroomQuiz.findMany({
          where: {
            OR: [
              ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : []),
              ...(quizIds.length > 0 ? [{ quizId: { in: quizIds } }] : []),
            ],
          },
        })
      : [],
    deckIds.length > 0 || bankIds.length > 0
      ? prisma.flashCardQuestionBank.findMany({
          where: {
            OR: [
              ...(deckIds.length > 0 ? [{ flashCardDeckId: { in: deckIds } }] : []),
              ...(bankIds.length > 0 ? [{ questionBankId: { in: bankIds } }] : []),
            ],
          },
        })
      : [],
    classroomIds.length > 0 || deckIds.length > 0
      ? prisma.classroomFlashCard.findMany({
          where: {
            OR: [
              ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : []),
              ...(deckIds.length > 0 ? [{ flashCardDeckId: { in: deckIds } }] : []),
            ],
          },
        })
      : [],
    prisma.studyGroupMember.findMany({
      where: {
        OR: [{ userId }, ...(groupIds.length > 0 ? [{ groupId: { in: groupIds } }] : [])],
      },
    }),
    prisma.progress.findMany({ where: { userId } }),
    prisma.quizAttempt.findMany({ where: { userId } }),
    prisma.challengeAttempt.findMany({ where: { userId } }),
    prisma.courseSubmission.findMany({ where: { userId } }),
    prisma.generationJob.findMany({ where: { userId } }),
    prisma.savedLesson.findMany({ where: { userId } }),
    prisma.sharedLesson.findMany({ where: { userId } }),
    prisma.classroomQuizAttempt.findMany({
      where: {
        OR: [{ userId }, ...(quizIds.length > 0 ? [{ quizId: { in: quizIds } }] : [])],
      },
    }),
    prisma.questionGenerationDraft.findMany({ where: { createdById: userId } }),
    prisma.studentCustomQuizAttempt.findMany({
      where: {
        OR: [{ userId }, ...(customQuizIds.length > 0 ? [{ customQuizId: { in: customQuizIds } }] : [])],
      },
    }),
    prisma.flashCardAttempt.findMany({
      where: {
        OR: [{ userId }, ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : [])],
      },
    }),
    prisma.coinTransaction.findMany({
      where: {
        OR: [{ userId }, ...(classroomIds.length > 0 ? [{ classroomId: { in: classroomIds } }] : [])],
      },
    }),
    prisma.lLMProviderShareUser.findMany({ where: { userId } }),
    prisma.tutorLLMProviderSettings.findMany({ where: { userId } }),
    prisma.tutorLLMRoleAssignment.findMany({ where: { userId } }),
  ]);

  const dependents: UserDeletionDependents = {
    classrooms: serializeRows(classrooms),
    subjects: serializeRows(subjects),
    classroomMembers: serializeRows(classroomMembers),
    classMembers: serializeRows(classMembers),
    classroomLessons: serializeRows(classroomLessons),
    questionBanks: serializeRows(questionBanks),
    questions: serializeRows(questions),
    classroomQuestionBanks: serializeRows(classroomQuestionBanks),
    quizzes: serializeRows(quizzes),
    quizQuestionBanks: serializeRows(quizQuestionBanks),
    classroomQuizzes: serializeRows(classroomQuizzes),
    flashCardDecks: serializeRows(flashCardDecks),
    flashCardQuestionBanks: serializeRows(flashCardQuestionBanks),
    classroomFlashCards: serializeRows(classroomFlashCards),
    studyGroups: serializeRows(ownedGroups),
    studyGroupMembers: serializeRows(studyGroupMembers),
    progress: serializeRows(progress),
    quizAttempts: serializeRows(quizAttempts),
    challengeAttempts: serializeRows(challengeAttempts),
    courseSubmissions: serializeRows(courseSubmissions),
    generationJobs: serializeRows(generationJobs),
    savedLessons: serializeRows(savedLessons),
    sharedLessons: serializeRows(sharedLessons),
    classroomQuizAttempts: serializeRows(classroomQuizAttempts),
    questionGenDrafts: serializeRows(questionGenDrafts),
    studentCustomQuizzes: serializeRows(studentCustomQuizzes),
    customQuizAttempts: serializeRows(customQuizAttempts),
    flashCardAttempts: serializeRows(flashCardAttempts),
    coinTransactions: serializeRows(coinTransactions),
    sharedLLMProviders: serializeRows(sharedLLMProviders),
    tutorLLMProviderSettings: serializeRows(tutorLLMProviderSettings),
    tutorLLMRoleAssignments: serializeRows(tutorLLMRoleAssignments),
  };

  const dependentCount = Object.values(dependents).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0,
  );

  return {
    ...pickUserDeletionSnapshot(user),
    dependents,
    dependentCount,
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

function countSnapshotDependents(snapshot: unknown): number {
  if (!snapshot || typeof snapshot !== "object") return 0;
  const snap = snapshot as UserDeletionSnapshot;
  if (snap.dependents) {
    return Object.values(snap.dependents).reduce(
      (sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0),
      0,
    );
  }
  return typeof snap.dependentCount === "number" ? snap.dependentCount : 0;
}

/**
 * Captures each account plus all of its classroom/activity/owned records, deletes the live
 * accounts (cascading live dependencies), and stores the snapshots in Deletion Records in
 * one transaction so nothing is lost if logging fails.
 */
export async function moveAccountsToDeletionRecords(
  userIds: string[],
  method: "ADMIN" | "SELF_SERVICE" = "ADMIN",
): Promise<{ deletedCount: number; snapshots: UserDeletionSnapshot[] }> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { deletedCount: 0, snapshots: [] };

  await ensureDeletionLogRoleColumn();
  const users = await prisma.user.findMany({
    where: { id: { in: uniqueIds } },
    select: USER_SNAPSHOT_SELECT,
  });
  const captured: Array<{
    userId: string;
    email: string;
    role: string;
    snapshot: UserDeletionSnapshot;
  }> = [];
  for (const user of users) {
    const snapshot = (await captureUserDeletionSnapshot(user.id)) ?? pickUserDeletionSnapshot(user);
    captured.push({ userId: user.id, email: user.email, role: user.role, snapshot });
  }

  await prisma.$transaction(async (tx) => {
    if (captured.length > 0) {
      await tx.user.deleteMany({ where: { id: { in: captured.map((entry) => entry.userId) } } });
    }
    for (const entry of captured) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "AccountDeletionLog" ("id", "email", "role", "method", "snapshot", "deletedAt") VALUES ($1, $2, $3, $4, $5::jsonb, NOW())`,
        crypto.randomUUID(),
        entry.email,
        entry.role,
        method,
        JSON.stringify(entry.snapshot),
      );
    }
  }, { timeout: 60000 });

  return { deletedCount: captured.length, snapshots: captured.map((entry) => entry.snapshot) };
}

/**
 * Permanently removes Deletion Records along with every saved dependency snapshot they hold.
 */
export async function deleteAccountDeletionLogs(
  ids: string[],
): Promise<{ deleted: number; deletedDependents: number }> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return { deleted: 0, deletedDependents: 0 };
  const rows = await prisma.accountDeletionLog.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, snapshot: true },
  });
  const deletedDependents = rows.reduce((sum, row) => sum + countSnapshotDependents(row.snapshot), 0);
  const result = await prisma.accountDeletionLog.deleteMany({
    where: { id: { in: rows.map((row) => row.id) } },
  });
  return { deleted: result.count, deletedDependents };
}

export async function listAccountDeletionLogs(): Promise<
  Array<{
    id: string;
    email: string | null;
    name: string | null;
    studentId: string | null;
    role: string | null;
    method: string;
    deletedAt: Date;
    hasSnapshot: boolean;
    dependentCount: number;
  }>
> {
  await ensureDeletionLogRoleColumn();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      email: string | null;
      name: string | null;
      studentId: string | null;
      role: string | null;
      method: string;
      deletedAt: Date;
      hasSnapshot: boolean;
      dependentCount: number | null;
    }>
  >(
    `SELECT "id", "email", "role", "method", "deletedAt", ("snapshot" IS NOT NULL) AS "hasSnapshot", COALESCE(("snapshot"->>'dependentCount')::int, 0) AS "dependentCount", NULLIF(TRIM("snapshot"->>'name'), '') AS "name", NULLIF(TRIM("snapshot"->>'studentId'), '') AS "studentId" FROM "AccountDeletionLog" ORDER BY "deletedAt" DESC`,
  );
  return rows.map((r) => ({
    ...r,
    name: typeof r.name === "string" ? r.name : null,
    studentId: typeof r.studentId === "string" ? r.studentId : null,
    dependentCount: Number(r.dependentCount ?? 0),
  }));
}

const VALID_ROLES = new Set(["STUDENT", "TUTOR", "ADMIN"]);

async function safeCreateMany(
  label: string,
  fn: () => Promise<{ count: number }>,
): Promise<number> {
  try {
    const res = await fn();
    return res.count;
  } catch (err) {
    console.warn(`Restore skip (${label}):`, err instanceof Error ? err.message : err);
    return 0;
  }
}

export async function restoreAccountDeletionLogs(ids: string[]): Promise<{
  restoredFull: number;
  restoredBasic: number;
  restoredDependents: number;
  defaultPasswordUsed?: string;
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
  let restoredDependents = 0;
  let defaultPasswordUsed: string | undefined;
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

      // Restore dependent tables only when the original user.id was preserved (FK consistency).
      const d = snap.dependents;
      if (!idTaken && snap.id && d && typeof d === "object") {
        // 1. Top-level owned resources
        if (d.classrooms?.length) {
          restoredDependents += await safeCreateMany("classrooms", () =>
            prisma.classroom.createMany({ data: d.classrooms as never[], skipDuplicates: true }),
          );
        }
        if (d.subjects?.length) {
          restoredDependents += await safeCreateMany("subjects", () =>
            prisma.subject.createMany({ data: d.subjects as never[], skipDuplicates: true }),
          );
        }
        if (d.questionBanks?.length) {
          restoredDependents += await safeCreateMany("questionBanks", () =>
            prisma.questionBank.createMany({ data: d.questionBanks as never[], skipDuplicates: true }),
          );
        }
        if (d.questions?.length) {
          restoredDependents += await safeCreateMany("questions", () =>
            prisma.question.createMany({ data: d.questions as never[], skipDuplicates: true }),
          );
        }
        if (d.quizzes?.length) {
          restoredDependents += await safeCreateMany("quizzes", () =>
            prisma.quiz.createMany({ data: d.quizzes as never[], skipDuplicates: true }),
          );
        }
        if (d.flashCardDecks?.length) {
          restoredDependents += await safeCreateMany("flashCardDecks", () =>
            prisma.flashCardDeck.createMany({ data: d.flashCardDecks as never[], skipDuplicates: true }),
          );
        }
        if (d.studyGroups?.length) {
          restoredDependents += await safeCreateMany("studyGroups", () =>
            prisma.studyGroup.createMany({ data: d.studyGroups as never[], skipDuplicates: true }),
          );
        }
        if (d.studentCustomQuizzes?.length) {
          restoredDependents += await safeCreateMany("studentCustomQuizzes", () =>
            prisma.studentCustomQuiz.createMany({ data: d.studentCustomQuizzes as never[], skipDuplicates: true }),
          );
        }

        // 2. Memberships & associations
        const assocBatches: Array<[string, Record<string, unknown>[] | undefined, () => Promise<{ count: number }>]> = [
          ["classroomMembers", d.classroomMembers, () => prisma.classroomMember.createMany({ data: d.classroomMembers as never[], skipDuplicates: true })],
          ["classMembers", d.classMembers, () => prisma.classMember.createMany({ data: d.classMembers as never[], skipDuplicates: true })],
          ["classroomLessons", d.classroomLessons, () => prisma.classroomLesson.createMany({ data: d.classroomLessons as never[], skipDuplicates: true })],
          ["classroomQuestionBanks", d.classroomQuestionBanks, () => prisma.classroomQuestionBank.createMany({ data: d.classroomQuestionBanks as never[], skipDuplicates: true })],
          ["quizQuestionBanks", d.quizQuestionBanks, () => prisma.quizQuestionBank.createMany({ data: d.quizQuestionBanks as never[], skipDuplicates: true })],
          ["classroomQuizzes", d.classroomQuizzes, () => prisma.classroomQuiz.createMany({ data: d.classroomQuizzes as never[], skipDuplicates: true })],
          ["flashCardQuestionBanks", d.flashCardQuestionBanks, () => prisma.flashCardQuestionBank.createMany({ data: d.flashCardQuestionBanks as never[], skipDuplicates: true })],
          ["classroomFlashCards", d.classroomFlashCards, () => prisma.classroomFlashCard.createMany({ data: d.classroomFlashCards as never[], skipDuplicates: true })],
          ["studyGroupMembers", d.studyGroupMembers, () => prisma.studyGroupMember.createMany({ data: d.studyGroupMembers as never[], skipDuplicates: true })],
        ];
        for (const [label, rowsArr, fn] of assocBatches) {
          if (rowsArr?.length) restoredDependents += await safeCreateMany(label, fn);
        }

        // 3. Attempts, progress, coins, LLM settings & drafts
        const userBatches: Array<[string, Record<string, unknown>[] | undefined, () => Promise<{ count: number }>]> = [
          ["progress", d.progress, () => prisma.progress.createMany({ data: d.progress as never[], skipDuplicates: true })],
          ["quizAttempts", d.quizAttempts, () => prisma.quizAttempt.createMany({ data: d.quizAttempts as never[], skipDuplicates: true })],
          ["challengeAttempts", d.challengeAttempts, () => prisma.challengeAttempt.createMany({ data: d.challengeAttempts as never[], skipDuplicates: true })],
          ["courseSubmissions", d.courseSubmissions, () => prisma.courseSubmission.createMany({ data: d.courseSubmissions as never[], skipDuplicates: true })],
          ["generationJobs", d.generationJobs, () => prisma.generationJob.createMany({ data: d.generationJobs as never[], skipDuplicates: true })],
          ["savedLessons", d.savedLessons, () => prisma.savedLesson.createMany({ data: d.savedLessons as never[], skipDuplicates: true })],
          ["sharedLessons", d.sharedLessons, () => prisma.sharedLesson.createMany({ data: d.sharedLessons as never[], skipDuplicates: true })],
          ["classroomQuizAttempts", d.classroomQuizAttempts, () => prisma.classroomQuizAttempt.createMany({ data: d.classroomQuizAttempts as never[], skipDuplicates: true })],
          ["questionGenDrafts", d.questionGenDrafts, () => prisma.questionGenerationDraft.createMany({ data: d.questionGenDrafts as never[], skipDuplicates: true })],
          ["customQuizAttempts", d.customQuizAttempts, () => prisma.studentCustomQuizAttempt.createMany({ data: d.customQuizAttempts as never[], skipDuplicates: true })],
          ["flashCardAttempts", d.flashCardAttempts, () => prisma.flashCardAttempt.createMany({ data: d.flashCardAttempts as never[], skipDuplicates: true })],
          ["coinTransactions", d.coinTransactions, () => prisma.coinTransaction.createMany({ data: d.coinTransactions as never[], skipDuplicates: true })],
          ["sharedLLMProviders", d.sharedLLMProviders, () => prisma.lLMProviderShareUser.createMany({ data: d.sharedLLMProviders as never[], skipDuplicates: true })],
          ["tutorLLMProviderSettings", d.tutorLLMProviderSettings, () => prisma.tutorLLMProviderSettings.createMany({ data: d.tutorLLMProviderSettings as never[], skipDuplicates: true })],
          ["tutorLLMRoleAssignments", d.tutorLLMRoleAssignments, () => prisma.tutorLLMRoleAssignment.createMany({ data: d.tutorLLMRoleAssignments as never[], skipDuplicates: true })],
        ];
        for (const [label, rowsArr, fn] of userBatches) {
          if (rowsArr?.length) restoredDependents += await safeCreateMany(label, fn);
        }
      }

      await prisma.$executeRawUnsafe(`DELETE FROM "AccountDeletionLog" WHERE "id" = $1`, row.id);
      restoredFull += 1;
    } else {
      // Legacy record without snapshot: recreate using the admin-configured default password
      const defaultPassword = await getDefaultPassword();
      defaultPasswordUsed = defaultPassword;
      const passwordHash = await bcrypt.hash(defaultPassword, 12);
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

  return { restoredFull, restoredBasic, restoredDependents, defaultPasswordUsed, skipped };
}
