import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const logs = await prisma.accountDeletionLog.findMany({
    select: { id: true, email: true, method: true, deletedAt: true },
    orderBy: { deletedAt: "desc" },
  });
  return NextResponse.json({ logs });
}

export async function DELETE(req: Request) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Select at least one deletion record" }, { status: 400 });
    }
    const result = await prisma.accountDeletionLog.deleteMany({ where: { id: { in: ids } } });
    return NextResponse.json({ deleted: result.count });
  } catch (error) {
    console.error("Delete deletion logs error:", error);
    return NextResponse.json({ error: "Could not delete the selected records" }, { status: 500 });
  }
}
