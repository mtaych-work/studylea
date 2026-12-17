import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import {
  listTrashedCategories,
  permanentlyDeleteTrashedCategories,
  restoreTrashedCategories,
  trashEmptyCategories,
} from "@/lib/category-trash";

async function requireAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ items: await listTrashedCategories() });
}

export async function POST(req: Request) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    if (body.action === "trash-empty") {
      return NextResponse.json({ trashed: await trashEmptyCategories(session.user.id) });
    }

    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    if (ids.length === 0) return NextResponse.json({ error: "Select at least one trashed category." }, { status: 400 });
    if (body.action === "restore") return NextResponse.json(await restoreTrashedCategories(ids));
    if (body.action === "delete") return NextResponse.json({ deleted: await permanentlyDeleteTrashedCategories(ids) });
    return NextResponse.json({ error: "Choose a valid trash action" }, { status: 400 });
  } catch (error) {
    console.error("Category trash action error:", error);
    return NextResponse.json({ error: "Could not update the category trash" }, { status: 500 });
  }
}
