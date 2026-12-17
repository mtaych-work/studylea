import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { generateBuiltinSvg, listBuiltinDesigns, parseTheme } from "@/lib/builtin-design";

async function requireAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ designs: await listBuiltinDesigns() });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Could not load built-in designs";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const theme = parseTheme(body?.theme);
  const categoryId = typeof body?.categoryId === "string" && body.categoryId.trim() ? body.categoryId.trim() : null;
  if (!theme) return NextResponse.json({ error: "Enter a theme for the design" }, { status: 400 });
  try {
    if (categoryId) {
      const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!category) return NextResponse.json({ error: "Category not found" }, { status: 400 });
    }
    const svg = await generateBuiltinSvg(theme);
    if (!svg) return NextResponse.json({ error: "The generated design did not pass the safety checks. Try again." }, { status: 422 });
    const design = await prisma.builtinDesign.create({ data: { svg, source: "admin", categoryId }, select: { id: true, svg: true, source: true, categoryId: true } });
    return NextResponse.json({ design }, { status: 201 });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown design generation error";
    console.error("Built-in design generation failed:", detail);
    return NextResponse.json({ error: detail }, { status: 502 });
  }
}
