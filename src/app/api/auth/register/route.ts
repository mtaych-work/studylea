// Change history
// - 2026-12-15: Added teacher/student registration with consent and password hashing.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";

export async function POST(request: Request) {
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const role = body.role === "TEACHER" ? "TEACHER" : "STUDENT";

  if (!name || !email || password.length < 8) {
    return NextResponse.json({ error: "Enter a name, valid email, and a password of at least 8 characters." }, { status: 400 });
  }
  if (!body.terms || !body.privacy) {
    return NextResponse.json({ error: "You must accept the Terms of Use and Privacy Policy." }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return NextResponse.json({ error: "An account already exists for this email." }, { status: 409 });

  const now = new Date();
  await prisma.user.create({
    data: {
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role,
      termsAcceptedAt: now,
      privacyAcceptedAt: now
    }
  });

  return NextResponse.json({ ok: true });
}
