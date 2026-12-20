import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { isProviderId } from "@/lib/llm-providers";
import { getProviderShares, hiddenProviders, saveProviderShare } from "@/lib/tutor-llm";

async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [shares, tutors] = await Promise.all([
    getProviderShares(),
    prisma.user.findMany({
      where: { role: "TUTOR" },
      select: { id: true, name: true, email: true },
      orderBy: [{ name: "asc" }, { email: "asc" }],
    }),
  ]);

  return NextResponse.json({
    shares,
    tutors,
    hiddenProviders: hiddenProviders(),
  });
}

export async function PUT(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const provider = body.provider;
    const isShared = body.isShared === true;
    const recipientIds: string[] = Array.isArray(body.recipientIds)
      ? body.recipientIds.filter((id: unknown): id is string => typeof id === "string")
      : [];

    if (!isProviderId(provider) || hiddenProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid provider." }, { status: 400 });
    }

    const share = await saveProviderShare({ provider, isShared, recipientIds });
    return NextResponse.json({ share });
  } catch (error) {
    console.error("Save LLM share error:", error);
    return NextResponse.json({ error: "Could not save LLM sharing settings." }, { status: 500 });
  }
}
