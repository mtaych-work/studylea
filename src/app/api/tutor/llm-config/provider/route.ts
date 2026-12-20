import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { isProviderId } from "@/lib/llm-providers";
import {
  clearTutorPrivateProviderKey,
  hiddenTutorProviders,
  saveTutorPrivateProviderSettings,
} from "@/lib/tutor-llm";

async function tutorOnlySession() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "TUTOR") return null;
  return session;
}

export async function PUT(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await req.json();
    const provider = body.provider;
    const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : undefined;

    if (!isProviderId(provider) || hiddenTutorProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid provider." }, { status: 400 });
    }

    const state = await saveTutorPrivateProviderSettings(session.user.id, {
      provider,
      baseUrl,
      apiKey,
    });
    return NextResponse.json({ provider: state });
  } catch (error) {
    console.error("Save tutor provider error:", error);
    return NextResponse.json({ error: "Could not save private provider settings." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const url = new URL(req.url);
    const provider = url.searchParams.get("provider");
    if (!isProviderId(provider) || hiddenTutorProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid provider." }, { status: 400 });
    }

    const state = await clearTutorPrivateProviderKey(session.user.id, provider);
    return NextResponse.json({ provider: state });
  } catch (error) {
    console.error("Clear tutor provider key error:", error);
    return NextResponse.json({ error: "Could not clear API key." }, { status: 500 });
  }
}
