// Change history
// - 2026-12-17: Added DELETE endpoint to remove a class.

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

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await prisma.class.delete({
      where: { id: params.id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete class error:", error);
    // If class has active students, prevent deletion or cascade-delete as needed.
    return NextResponse.json(
      { error: "Could not delete the class. It may have active students." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";

    if (!name) return NextResponse.json({ error: "Class is required." }, { status: 400 });

    await prisma.class.update({
      where: { id: params.id },
      data: {
        name: name.slice(0, 120),
        description: description ? description.slice(0, 1000) : null,
      },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update class error:", error);
    return NextResponse.json({ error: "Could not update the class." }, { status: 500 });
  }
}