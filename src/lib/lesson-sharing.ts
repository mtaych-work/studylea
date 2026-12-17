/**
 * Lesson sharing helpers: creates random share tokens, reads the admin sharing settings,
 * removes expired links, and loads a shared lesson with every internal ID stripped.
 *
 * Change history:
 * - Created: lesson sharing helpers for public read-only lesson links.
 * - Changed: loadSharedLesson treats admin-disabled links as unusable (kept, not deleted) and counts friend page views.
 *   Added the active-link filter used by the share limit.
 */
import { randomBytes } from "crypto";
import prisma from "@/lib/prisma";

export const LESSON_SHARE_DEFAULTS = { enabled: true, days: 3, limitPerUser: 5 };

export type LessonShareSettings = typeof LESSON_SHARE_DEFAULTS;

/**
 * Reads the admin lesson sharing settings, falling back to the defaults when no settings row exists yet.
 */
export async function getLessonShareSettings(): Promise<LessonShareSettings> {
  const settings = await prisma.appSettings.findUnique({
    where: { id: 1 },
    select: { lessonShareEnabled: true, lessonShareDays: true, lessonShareLimitPerUser: true },
  });
  return {
    enabled: settings?.lessonShareEnabled ?? LESSON_SHARE_DEFAULTS.enabled,
    days: settings?.lessonShareDays ?? LESSON_SHARE_DEFAULTS.days,
    limitPerUser: settings?.lessonShareLimitPerUser ?? LESSON_SHARE_DEFAULTS.limitPerUser,
  };
}

/**
 * Creates a random, URL-safe token of 192 bits. It is not derived from the lesson or user ID.
 */
export function createShareToken(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Deletes share links that have expired, so the table does not grow without limit.
 */
export async function deleteExpiredSharedLessons(now: Date = new Date()): Promise<void> {
  await prisma.sharedLesson.deleteMany({ where: { expiresAt: { lte: now } } });
}

/**
 * Builds the public view of a lesson for a shared link.
 * Drops every internal ID, the prompt drafts, and the publishing fields, and gives contents positional keys.
 */
export function toSharedLessonView(lesson: {
  title: string;
  description: string | null;
  estimatedMinutes: number;
  sourceBasis: string | null;
  category: { name: string; color: string | null };
  source: { author: string | null } | null;
  contents: Array<{ type: string; content: string }>;
}) {
  return {
    title: lesson.title,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    sourceBasis: lesson.sourceBasis,
    category: { name: lesson.category.name, color: lesson.category.color },
    source: lesson.source ? { author: lesson.source.author } : null,
    contents: lesson.contents.map((item, index) => ({ id: `part-${index}`, type: item.type, content: item.content })),
  };
}

export type SharedLessonView = ReturnType<typeof toSharedLessonView>;

/**
 * Loads the lesson behind a share token. Returns null when the token is unknown, expired, disabled by an admin,
 * or the lesson is no longer published. Expired rows are deleted on the way; disabled rows are kept so an admin can enable them.
 * A successful load counts one view on the link.
 */
export async function loadSharedLesson(token: string, now: Date = new Date()): Promise<SharedLessonView | null> {
  const share = await prisma.sharedLesson.findUnique({
    where: { token },
    select: {
      expiresAt: true,
      disabledAt: true,
      lesson: {
        select: {
          title: true,
          description: true,
          estimatedMinutes: true,
          sourceBasis: true,
          isPublished: true,
          category: { select: { name: true, color: true } },
          source: { select: { author: true } },
          contents: { orderBy: { order: "asc" }, select: { type: true, content: true } },
        },
      },
    },
  });
  if (!share) return null;
  if (share.expiresAt <= now) {
    await prisma.sharedLesson.deleteMany({ where: { token } });
    return null;
  }
  if (share.disabledAt || !share.lesson.isPublished) return null;

  // Counting is best-effort: a failed counter write must not block the friend from reading the lesson.
  prisma.sharedLesson
    .update({ where: { token }, data: { viewCount: { increment: 1 }, lastViewedAt: now } })
    .catch((error: unknown) => console.error("Count shared lesson view error:", error));
  return toSharedLessonView(share.lesson);
}

