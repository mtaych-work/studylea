import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { newLearnerTrialEndsAt } from "@/lib/account-access";
import prisma from "@/lib/prisma";

// Uses getServerSession rather than getActiveSession so expired trial users can still accept the terms.
async function signedInUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user.id ?? null;
}

export async function GET() {
  const userId = await signedInUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { termsAcceptedAt: true, privacyAcceptedAt: true, trialEndsAt: true, role: true, mustChangePassword: true },
  });
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({
    accepted: Boolean(user.termsAcceptedAt && user.privacyAcceptedAt),
    trialEndsAt: user.trialEndsAt,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  });
}

export async function POST(req: Request) {
  const userId = await signedInUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, termsAcceptedAt: true, privacyAcceptedAt: true, trialEndsAt: true, mustChangePassword: true },
    });
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (body.accept === true) {
      const now = new Date();
      await prisma.user.update({
        where: { id: userId },
        data: {
          termsAcceptedAt: user.termsAcceptedAt ?? now,
          privacyAcceptedAt: user.privacyAcceptedAt ?? now,
        },
      });
      return NextResponse.json({ accepted: true, trialEndsAt: user.trialEndsAt, role: user.role, mustChangePassword: user.mustChangePassword });
    }

    // Declining keeps the account on trial. Accounts that already have an expiry keep it.
    if (user.trialEndsAt) return NextResponse.json({ accepted: false, trialEndsAt: user.trialEndsAt, role: user.role, mustChangePassword: user.mustChangePassword });
    const trialEndsAt = await newLearnerTrialEndsAt(user.role);
    if (trialEndsAt) await prisma.user.update({ where: { id: userId }, data: { trialEndsAt } });
    return NextResponse.json({ accepted: false, trialEndsAt, role: user.role, mustChangePassword: user.mustChangePassword });
  } catch (error) {
    console.error("Consent update error:", error);
    return NextResponse.json({ error: "Could not save your choice" }, { status: 500 });
  }
}