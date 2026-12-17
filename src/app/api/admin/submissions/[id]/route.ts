/*
 * Change history
 * - 2026-12-16: Draft lesson edits now retain and validate application steps and use cases.
 * - 2026-12-12: Prisma model renamed from Book to Source; submission and lesson links use sourceId (bookId column).
 * - 2026-12-12: Approval reuses the draft's linked book (CourseSubmission.bookId) when present; it
 *   falls back to finding or creating the book by source labels, using the stored sourceType.
 * - 2026-12-12: Fallback splits book labels into title and author (splitBookLabel) before finding or creating the book.
 */

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { parseDraft, type DraftLesson } from "@/lib/learner-draft";
import { sharedBookForSource } from "@/lib/book-header";
import { splitBookLabel } from "@/lib/book-author";
import { isSafeHeaderSvg } from "@/lib/presentation";

function lessonFingerprint(parts: string[]): string {
  return parts.map((part) => part.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim()).join("\n");
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (!["reject", "approveLesson", "rejectLesson", "updateLesson"].includes(body.action)) return NextResponse.json({ error: "Choose a valid review action" }, { status: 400 });
    const submission = await prisma.courseSubmission.findUnique({ where: { id: params.id } });
    if (!submission || submission.status !== "PENDING") return NextResponse.json({ error: "Pending learner submission not found" }, { status: 404 });

    if (body.action === "updateLesson") {
      const current = parseDraft(submission.draftContent);
      if (!current) return NextResponse.json({ error: "Generate this request before reviewing its lessons." }, { status: 422 });
      const index = body.lessonIndex;
      if (!Number.isInteger(index) || index < 0 || index >= current.lessons.length) return NextResponse.json({ error: "This lesson is no longer awaiting review." }, { status: 409 });
      if (body.lessonTitle !== current.lessons[index].title) return NextResponse.json({ error: "The course changed. Refresh and review the current lesson list." }, { status: 409 });
      const edit = body.lesson ?? {};
      if (edit.headerSvg !== undefined && edit.headerSvg !== null && (typeof edit.headerSvg !== "string" || !isSafeHeaderSvg(edit.headerSvg))) {
        return NextResponse.json({ error: "The card header must be a safe SVG." }, { status: 400 });
      }
      const original = current.lessons[index];
      const updated: DraftLesson = {
        ...original,
        title: typeof edit.title === "string" ? edit.title.trim() : original.title,
        description: typeof edit.description === "string" ? edit.description.trim() : original.description,
        paragraphs: Array.isArray(edit.paragraphs) ? edit.paragraphs.map((item: unknown) => String(item).trim()).filter(Boolean) : original.paragraphs,
        application: Array.isArray(edit.application) ? edit.application.map((item: unknown) => String(item).trim()).filter(Boolean).slice(0, 3) : original.application,
        useCases: Array.isArray(edit.useCases) ? edit.useCases.map((item: unknown) => String(item).trim()).filter(Boolean).slice(0, 3) : original.useCases,
        keyTakeaways: Array.isArray(edit.keyTakeaways) ? edit.keyTakeaways.map((item: unknown) => String(item).trim()).filter(Boolean) : original.keyTakeaways,
        quiz: Array.isArray(edit.quiz) ? edit.quiz : original.quiz,
        svg: edit.svg === null || typeof edit.svg === "string" ? edit.svg : original.svg,
      };
      const headerSvg = edit.headerSvg === null ? null : typeof edit.headerSvg === "string" ? edit.headerSvg : current.headerSvg;
      const nextLessons = current.lessons.map((item, lessonIndex) => (lessonIndex === index ? updated : item));
      const validated = parseDraft(JSON.stringify({ ...current, headerSvg, lessons: nextLessons }));
      if (!validated) {
        return NextResponse.json({ error: "This lesson needs a title, at least one paragraph, three key takeaways, and at least one valid quiz question." }, { status: 422 });
      }
      await prisma.courseSubmission.update({ where: { id: submission.id }, data: { draftContent: JSON.stringify(validated) } });
      return NextResponse.json({ status: "PENDING", draft: validated }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
    }

    if (body.action === "approveLesson" || body.action === "rejectLesson") {
      const draft = parseDraft(submission.draftContent);
      if (!draft) return NextResponse.json({ error: "Generate this request before reviewing its lessons." }, { status: 422 });
      const index = body.lessonIndex;
      if (!Number.isInteger(index) || index < 0 || index >= draft.lessons.length) return NextResponse.json({ error: "This lesson is no longer awaiting review." }, { status: 409 });
      const lesson = draft.lessons[index];
      if (typeof body.lessonTitle !== "string" || body.lessonTitle !== lesson.title) return NextResponse.json({ error: "The course changed. Refresh and review the current lesson list." }, { status: 409 });
      const selectedCategoryId = body.action === "approveLesson" && typeof body.categoryId === "string" ? body.categoryId : "";
      const selectedCategory = selectedCategoryId
        ? await prisma.category.findUnique({ where: { id: selectedCategoryId }, select: { id: true, name: true } })
        : null;
      if (selectedCategoryId && !selectedCategory) {
        return NextResponse.json({ error: "The selected category no longer exists. Refresh and choose another category." }, { status: 400 });
      }
      const targetCategoryName = selectedCategory?.name ?? draft.category.name.trim();

      const metadata = JSON.parse(submission.draftContent) as { _approvedLessonCount?: number };
      const approvedBefore = Number.isInteger(metadata._approvedLessonCount) ? metadata._approvedLessonCount! : 0;
      const approving = body.action === "approveLesson";
      const approvedAfter = approvedBefore + (approving ? 1 : 0);
      const remaining = draft.lessons.filter((_, lessonIndex) => lessonIndex !== index);
      const finalStatus = remaining.length ? "PENDING" : approvedAfter > 0 ? "APPROVED" : "REJECTED";

      if (approving) {
        const existingCategory = selectedCategory ?? await prisma.category.findFirst({
          where: { name: targetCategoryName },
          select: { id: true, name: true },
        });
        if (existingCategory) {
          const existingLessons = await prisma.lesson.findMany({
            where: { categoryId: existingCategory.id },
            select: {
              title: true,
              description: true,
              content: true,
              contents: { where: { type: "text" }, select: { content: true }, orderBy: { order: "asc" } },
            },
          });
          const wanted = lessonFingerprint([lesson.title, lesson.description ?? "", ...lesson.paragraphs]);
          const duplicate = existingLessons.some((existing) => lessonFingerprint([
            existing.title,
            existing.description ?? "",
            ...(existing.contents.length ? existing.contents.map((part) => part.content) : existing.content ? [existing.content] : []),
          ]) === wanted);
          if (duplicate) {
            return NextResponse.json({
              duplicate: true,
              error: `“${lesson.title}” matches an existing lesson in “${targetCategoryName}”. It was not published and remains in this request.`,
            }, { status: 409 });
          }
        }
      }

      await prisma.$transaction(async (tx) => {
        if (approving) {
          let category = selectedCategoryId
            ? await tx.category.findUnique({ where: { id: selectedCategoryId } })
            : await tx.category.findFirst({ where: { name: targetCategoryName } });
          if (!category) {
            const count = await tx.category.count();
            const colors = ["indigo", "purple", "emerald", "rose", "blue", "amber"];
            category = await tx.category.create({
              data: {
                name: draft.category.name.trim(),
                slug: (draft.category.slug || draft.category.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
                color: colors[count % colors.length],
                order: count + 1,
              },
            });
          }
          const lastLesson = await tx.lesson.findFirst({ where: { categoryId: category.id }, orderBy: { order: "desc" }, select: { order: true } });
          const order = (lastLesson?.order ?? 0) + 1;
          // Lessons from the same source share one Book and its card header, whichever category they are in.
          // A draft saved against an existing book keeps that link by ID; otherwise the book is found or created by its source labels.
          const linkedBook = submission.sourceId ? await tx.source.findUnique({ where: { id: submission.sourceId } }) : null;
          const sharedBook = linkedBook ?? (submission.sourceSummary.trim()
            ? await sharedBookForSource(tx, submission.sourceSummary.split(" | ").map((label) => (submission.sourceType === "book" ? splitBookLabel(label) : { title: label })), { svg: draft.headerSvg ?? null, statement: draft.headerStatement ?? null }, submission.sourceType)
            : null);
          const sourceId = sharedBook?.id ?? null;
          const headerSvg = sharedBook ? sharedBook.headerSvg : draft.headerSvg ?? null;
          await tx.lesson.create({
            data: {
              title: lesson.title,
              slug: lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
              description: lesson.description || null,
              content: lesson.paragraphs.join("\n\n"),
              summary: lesson.keyTakeaways.join("\n"),
              categoryId: category.id,
              estimatedMinutes: lesson.estimatedMinutes || 3,
              order,
              isPublished: true,
              visualPromptDraft: lesson.visualStatement ?? null,
              createdById: submission.userId,
              generationJobId: submission.generationJobId,
              sourceBasis: lesson.sourceBasis ?? null,
              sourceId,
              headerSource: sourceId && headerSvg ? "book" : null,
              contents: { create: [
                { type: "source", content: lesson.source || submission.sourceSummary, order: -1 },
                ...(lesson.svg ? [{ type: "visual", content: lesson.svg, order: 0 }] : []),
                ...(headerSvg ? [{ type: "header", content: headerSvg, order: -3 }] : []),
                { type: "takeaways", content: JSON.stringify(lesson.keyTakeaways), order: 1 },
                 ...(lesson.application?.length || lesson.useCases?.length ? [{
                   type: "application",
                   content: JSON.stringify({ application: lesson.application ?? [], useCases: lesson.useCases ?? [] }),
                   order: 1,
                 }] : []),
                ...lesson.paragraphs.map((content, paragraphIndex) => ({ type: "text", content, order: paragraphIndex + 2 })),
                ...lesson.quiz.map((quiz, quizIndex) => ({ type: "quiz", content: JSON.stringify(quiz), order: lesson.paragraphs.length + quizIndex + 2 })),
              ] },
            },
          });
        }

        await tx.courseSubmission.update({
          where: { id: submission.id },
          data: {
            draftContent: JSON.stringify({ ...draft, lessons: remaining, _approvedLessonCount: approvedAfter }),
            status: finalStatus,
            reviewedById: remaining.length ? null : session.user.id,
            reviewedAt: remaining.length ? null : new Date(),
          },
        });
      });

      return NextResponse.json({
        status: finalStatus,
        action: body.action,
        remaining: remaining.length,
        published: approving ? 1 : 0,
        draft: remaining.length ? { ...draft, lessons: remaining, _approvedLessonCount: approvedAfter } : null,
      }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
    }

    if (body.action === "reject") {
      await prisma.courseSubmission.update({ where: { id: submission.id }, data: { status: "REJECTED", reviewedById: session.user.id, reviewedAt: new Date() } });
      return NextResponse.json({ status: "REJECTED" });
    }

    return NextResponse.json({ error: "Review each lesson individually." }, { status: 400 });
  } catch (error) {
    console.error("Review learner submission error:", error);
    return NextResponse.json({ error: "Could not review learner submission" }, { status: 500 });
  }
}
