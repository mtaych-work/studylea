import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const DEFAULT_TRIAL_DAYS: number | null = null;

export async function newLearnerTrialEndsAt(role: string): Promise<Date | null> {
  if (role === "ADMIN") return null;
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 }, select: { trialDays: true } });
  const trialDays = settings ? settings.trialDays : DEFAULT_TRIAL_DAYS;
  return trialDays === null ? null : new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);
}

export async function getSessionAccess() {
  const session = await getServerSession(authOptions);
  if (!session) return { session: null, expired: false, mustChangePassword: false };
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { trialEndsAt: true, mustChangePassword: true } });
  if (!user) return { session: null, expired: false, mustChangePassword: false };
  return {
    session,
    expired: Boolean(user.trialEndsAt && user.trialEndsAt.getTime() <= Date.now()),
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

export async function getActiveSession() {
  const access = await getSessionAccess();
  return access.expired ? null : access.session;
}
