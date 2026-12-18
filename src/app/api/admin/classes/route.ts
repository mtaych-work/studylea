// Change history
// - 2026-12-17: Admin class creation no longer captures or requires Module Code; subject is stored as an empty string until a tutor sets it.
// - 2026-12-17: Created admin Class Management API to list tutors and classrooms, and to create a new classroom owned by a selected tutor.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const classes = await prisma.class.findMany({
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      members: { where: { role: "STUDENT", status: "ACTIVE" }, select: { id: true } },
    },
    orderBy: [{ name: "asc" }],
  });

  return NextResponse.json({
    classes: classes.map(({ members, ...cls }) => ({
      ...cls,
      subject: cls.description || "",
      studentCount: members.length,
    })),
  });
}

export async function POST(request: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";

    if (!name) return NextResponse.json({ error: "Class is required." }, { status: 400 });

    const cls = await prisma.class.create({
      data: {
        name: name.slice(0, 120),
        description: description ? description.slice(0, 1000) : null,
      },
      select: {
        id: true,
        name: true,
        description: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ class: cls }, { status: 201 });
  } catch (error) {
    console.error("Create admin class error:", error);
    return NextResponse.json({ error: "Could not create the class." }, { status: 500 });
  }
}
