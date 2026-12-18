/*
 * Change history
 * - 2026-12-14: Category updates persist reassigned learning theme values.
 * - 2026-12-12: Prisma model renamed from Book to Source; the category book count uses prisma.source.
 */

import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getActiveSession();

    if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // A book is linked to a category through its lessons, so a category with any such book is kept.
    const bookCount = await prisma.source.count({ where: { lessons: { some: { categoryId: params.id } } } });
    if (bookCount > 0) {
      return NextResponse.json(
        { error: `This category has ${bookCount} book(s). Move its lessons to another category before deleting it.` },
        { status: 409 }
      );
    }

    await prisma.category.delete({
      where: { id: params.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete category error:", error);
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getActiveSession();
  if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const color = typeof body.color === "string" ? body.color.trim().toLowerCase() : "";
    if (!name || !slug) {
      return NextResponse.json({ error: "Name and slug are required" }, { status: 400 });
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json({ error: "Slug must use lowercase letters, numbers, and hyphens" }, { status: 400 });
    }
    const duplicate = await prisma.category.findFirst({
      where: { slug, NOT: { id: params.id } },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json({ error: "That slug is already in use" }, { status: 409 });
    }
    const category = await prisma.category.update({
      where: { id: params.id },
      data: { name, slug, ...(color ? { color } : {}) },
    });
    return NextResponse.json({ category });
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json({ error: "Could not update category" }, { status: 500 });
  }
}
