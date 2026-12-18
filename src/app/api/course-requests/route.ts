/*
 * Change history
 * - 2026-12-12: Book requests accept an optional "author" field, combined into a normalized
 *   "Title by A,B" reference before the request is stored.
 * - 2026-12-12: Requests store the bare reference and its type in sourceType, without a label prefix.
 */

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { bookReferenceWithAuthors } from "@/lib/book-author";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role?.toUpperCase() === "ADMIN") return NextResponse.json({ error: "Admins cannot submit learner course requests." }, { status: 403 });

  try {
    const body = await req.json();
    const source = body?.sources?.[0];
    const type = typeof source?.type === "string" ? source.type : "";
    const titleOrReference = typeof source?.reference === "string" ? source.reference.trim() : "";
    const author = typeof source?.author === "string" ? source.author.slice(0, 300) : "";
    const reference = type === "book" ? bookReferenceWithAuthors(titleOrReference, author) : titleOrReference;
    const content = typeof source?.content === "string" ? source.content.trim() : "";
    const learningGoal = typeof body?.learningGoal === "string" ? body.learningGoal.trim().slice(0, 1000) : "";
    const lessonCount = typeof body?.lessonCount === "number" && [3, 5, 8].includes(body.lessonCount) ? body.lessonCount : 5;

    if (!["book", "website", "idea"].includes(type)) return NextResponse.json({ error: "Choose a book, topic, or website URL." }, { status: 400 });
    if (!reference || reference.length > 500 || content.length > 20_000) return NextResponse.json({ error: "Enter a title, URL, or idea under 500 characters. Extra context must be under 20,000 characters." }, { status: 400 });
    if (type === "website" && !/^https:\/\//i.test(reference)) return NextResponse.json({ error: "Website requests must use an HTTPS URL." }, { status: 400 });

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const submittedRecently = await prisma.courseSubmission.count({ where: { userId: session.user.id, createdAt: { gte: since } } });
    if (submittedRecently >= 2) return NextResponse.json({ error: "You can submit up to two course ideas every 24 hours." }, { status: 429 });

    const sourceSummary = reference;
    const submission = await prisma.courseSubmission.create({
      data: {
        userId: session.user.id,
        categoryName: reference,
        sourceSummary,
        sourceType: type,
        draftContent: JSON.stringify({ request: true, sources: [{ type, reference, content }], learningGoal, lessonCount }),
        lessonCount,
      },
      select: { id: true },
    });
    return NextResponse.json({ submissionId: submission.id, pendingAdminGeneration: true }, { status: 202 });
  } catch (error) {
    console.error("Create course request error:", error);
    return NextResponse.json({ error: "Could not submit this course request." }, { status: 500 });
  }
}
