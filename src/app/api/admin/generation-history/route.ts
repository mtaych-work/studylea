import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

type StoredInput = { labels?: unknown; lessonCount?: unknown };
type StoredResult = { courseTitle?: unknown; category?: { name?: unknown } };

function parseStored<T>(value: string): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export async function GET() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allJobs = await prisma.generationJob.findMany({
    select: { id: true, userId: true, requestedById: true, status: true, step: true, error: true, inputJson: true, resultJson: true, createdAt: true, updatedAt: true },
    orderBy: { createdAt: "desc" },
  });
  const jobs = allJobs.slice(0, 200);
  const userIds = Array.from(new Set(allJobs.flatMap((job) => [job.userId, job.requestedById]).filter((id): id is string => Boolean(id))));
  const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } });
  const userById = new Map(users.map((user) => [user.id, user]));
  const savedCounts = await prisma.lesson.groupBy({
    by: ["generationJobId"],
    where: { generationJobId: { in: jobs.map((job) => job.id) } },
    _count: { _all: true },
  });
  const savedByJob = new Map(savedCounts.map((row) => [row.generationJobId, row._count._all]));
  const describe = (id: string | null) => {
    if (!id) return null;
    const user = userById.get(id);
    return { id, name: user?.name ?? null, email: user?.email ?? null };
  };

  // Sources are grouped by normalized label across every run, newest run first, so the first entry seen per label is its latest run.
  const sourceMap = new Map<string, { label: string; timesProcessed: number; firstProcessedAt: Date; lastProcessedAt: Date; lastStatus: string; lastRunBy: ReturnType<typeof describe>; lastRequestedBy: ReturnType<typeof describe> }>();
  for (const job of allJobs) {
    if (job.status === "FAILED") continue;
    const labels = parseStored<StoredInput>(job.inputJson)?.labels;
    if (!Array.isArray(labels)) continue;
    for (const label of Array.from(new Set(labels.filter((item): item is string => typeof item === "string").map((item) => item.trim())))) {
      const key = label.toLowerCase();
      const existing = sourceMap.get(key);
      if (existing) {
        existing.timesProcessed += 1;
        existing.firstProcessedAt = job.createdAt;
      } else {
        sourceMap.set(key, { label, timesProcessed: 1, firstProcessedAt: job.createdAt, lastProcessedAt: job.createdAt, lastStatus: job.status, lastRunBy: describe(job.userId), lastRequestedBy: describe(job.requestedById) });
      }
    }
  }
  const sourceSummary = Array.from(sourceMap.values()).sort((a, b) => b.lastProcessedAt.getTime() - a.lastProcessedAt.getTime());

  // Lessons saved before tracking have no generationJobId. Infer their run from a matching source label saved within a day after the run started.
  const normalize = (label: string) => label.trim().toLowerCase();
  const candidateRuns = allJobs
    .filter((job) => job.status !== "FAILED")
    .map((job) => {
      const labels = parseStored<StoredInput>(job.inputJson)?.labels;
      return { job, labels: new Set(Array.isArray(labels) ? labels.filter((label): label is string => typeof label === "string").map(normalize) : []) };
    });
  const legacyContents = await prisma.lessonContent.findMany({
    where: { type: "source", lesson: { generationJobId: null } },
    select: { content: true, lesson: { select: { id: true, title: true, createdAt: true } } },
    orderBy: { lesson: { createdAt: "desc" } },
    take: 500,
  });
  const DAY_MS = 24 * 60 * 60 * 1000;
  const inferredLessons = legacyContents.map((row) => {
    const savedAt = row.lesson.createdAt.getTime();
    const labels = row.content.split("|").map(normalize).filter(Boolean);
    const match = candidateRuns.find(({ job, labels: runLabels }) => job.createdAt.getTime() <= savedAt && savedAt - job.createdAt.getTime() <= DAY_MS && labels.some((label) => runLabels.has(label)));
    return {
      lessonId: row.lesson.id,
      title: row.lesson.title,
      createdAt: row.lesson.createdAt,
      sources: row.content,
      inferredRunId: match?.job.id ?? null,
      inferredRunBy: match ? describe(match.job.userId) : null,
      inferredRequestedBy: match ? describe(match.job.requestedById) : null,
    };
  });

  const history = jobs.map((job) => {
    const input = parseStored<StoredInput>(job.inputJson);
    const result = parseStored<StoredResult>(job.resultJson);
    const courseTitle = typeof result?.courseTitle === "string" ? result.courseTitle : typeof result?.category?.name === "string" ? result.category.name : null;
    return {
      id: job.id,
      status: job.status,
      step: job.step,
      error: job.error || null,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      generatedBy: describe(job.userId),
      requestedBy: describe(job.requestedById),
      sources: Array.isArray(input?.labels) ? input.labels.filter((label): label is string => typeof label === "string") : [],
      lessonCountRequested: typeof input?.lessonCount === "number" ? input.lessonCount : null,
      courseTitle,
      lessonsSaved: savedByJob.get(job.id) ?? 0,
    };
  });

  return NextResponse.json({ history, sourceSummary, inferredLessons });
}
