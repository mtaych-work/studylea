import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  getTrashRetentionDays,
  permanentlyDeleteTrashedLessons,
  purgeExpiredTrash,
  restoreTrashedLessons,
} from "@/lib/lesson-trash";

async function requireAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await purgeExpiredTrash();
  const [items, retentionDays, categories] = await Promise.all([
    prisma.trashedLesson.findMany({
      orderBy: { deletedAt: "desc" },
      select: { id: true, title: true, categoryId: true, deletedAt: true, snapshot: true },
    }),
    getTrashRetentionDays(),
    prisma.category.findMany({ select: { id: true, name: true } }),
  ]);
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  return NextResponse.json({
    retentionDays,
    items: items.map((item) => {
      const snapshot = JSON.parse(item.snapshot) as { lesson: { description: string | null; estimatedMinutes: number }; contents: unknown[] };
      return {
        id: item.id,
        title: item.title,
        description: snapshot.lesson.description,
        estimatedMinutes: snapshot.lesson.estimatedMinutes,
        contentCount: snapshot.contents.length,
        categoryName: categoryNames.get(item.categoryId) ?? null,
        deletedAt: item.deletedAt,
      };
    }),
  });
}

export async function PUT(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const retentionDays = Number(body.retentionDays);
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      return NextResponse.json({ error: "Choose a retention period from 1 to 3,650 days." }, { status: 400 });
    }
    await prisma.appSettings.upsert({
      where: { id: 1 },
      create: { id: 1, trashRetentionDays: retentionDays },
      update: { trashRetentionDays: retentionDays },
    });
    return NextResponse.json({ retentionDays });
  } catch (error) {
    console.error("Save trash retention error:", error);
    return NextResponse.json({ error: "Could not save the trash retention period" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    if (ids.length === 0) return NextResponse.json({ error: "Select at least one trashed lesson." }, { status: 400 });

    if (body.action === "restore") return NextResponse.json(await restoreTrashedLessons(ids));
    if (body.action === "delete") return NextResponse.json({ deleted: await permanentlyDeleteTrashedLessons(ids) });
    return NextResponse.json({ error: "Choose a valid trash action" }, { status: 400 });
  } catch (error) {
    console.error("Trash action error:", error);
    return NextResponse.json({ error: "Could not update the trash" }, { status: 500 });
  }
}
