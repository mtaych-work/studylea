import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { generateBuiltinSvg, parseTheme } from "@/lib/builtin-design";

async function requireAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

/** Regenerates an existing built-in design in place for a new theme. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const theme = parseTheme(body?.theme);
  const hasCategoryId = Object.prototype.hasOwnProperty.call(body ?? {}, "categoryId");
  const categoryId = typeof body?.categoryId === "string" && body.categoryId.trim() ? body.categoryId.trim() : null;
  if (!theme && !hasCategoryId) return NextResponse.json({ error: "Enter a theme or choose a category" }, { status: 400 });
  try {
    const existing = await prisma.builtinDesign.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Design not found" }, { status: 404 });
    if (categoryId) {
      const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!category) return NextResponse.json({ error: "Category not found" }, { status: 400 });
    }
    if (hasCategoryId && !theme) {
      const design = await prisma.builtinDesign.update({ where: { id: params.id }, data: { categoryId }, select: { id: true, svg: true, source: true, categoryId: true } });
      return NextResponse.json({ design });
    }
    const svg = await generateBuiltinSvg(theme);
    if (!svg) return NextResponse.json({ error: "The regenerated design did not pass the safety checks. Try again." }, { status: 422 });
    const design = await prisma.builtinDesign.update({ where: { id: params.id }, data: { svg, source: "admin", categoryId }, select: { id: true, svg: true, source: true, categoryId: true } });
    return NextResponse.json({ design });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown design generation error";
    console.error("Built-in design regeneration failed:", detail);
    return NextResponse.json({ error: detail }, { status: 502 });
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await prisma.builtinDesign.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete built-in design error:", error);
    return NextResponse.json({ error: "Could not delete the design" }, { status: 500 });
  }
}
