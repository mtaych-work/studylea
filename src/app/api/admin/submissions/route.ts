import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

export async function GET() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const submissions = await prisma.courseSubmission.findMany({
    where: { status: "PENDING" },
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ submissions: submissions.map(({ draftContent, ...submission }) => {
    let parsed: unknown = null;
    try { parsed = JSON.parse(draftContent) as unknown; } catch { /* malformed draft */ }
    const isRequest = typeof parsed === "object" && parsed !== null && "request" in parsed && parsed.request === true;
    return { ...submission, request: isRequest ? parsed : null, draft: isRequest ? null : parsed };
  }) }, { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } });
}
