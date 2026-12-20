import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { listProviderModels, probeLLMModel, resolveProviderConnection } from "@/lib/llm";
import { isProviderId } from "@/lib/llm-providers";
import {
  hiddenTutorProviders,
  isSystemProviderSharedWithTutor,
  resolveTutorDraftConnection,
} from "@/lib/tutor-llm";

async function tutorOnlySession() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "TUTOR") return null;
  return session;
}

export async function POST(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await req.json();
    const provider = body.provider;
    const source = body.source === "system" ? "system" : "private";
    const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : undefined;
    const model = typeof body.model === "string" ? body.model.trim() : "";

    if (!isProviderId(provider) || hiddenTutorProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid provider." }, { status: 400 });
    }

    let connection;
    if (source === "system") {
      const allowed = await isSystemProviderSharedWithTutor(session.user.id, provider);
      if (!allowed) {
        return NextResponse.json({ error: "This System LLM is not shared with your account." }, { status: 403 });
      }
      connection = await resolveProviderConnection(provider);
    } else {
      connection = await resolveTutorDraftConnection(session.user.id, {
        provider,
        baseUrl,
        apiKey,
      });
    }

    const models = await listProviderModels(connection);
    let modelOk: boolean | undefined;
    let modelMessage: string | undefined;
    if (model) {
      const probe = await probeLLMModel({
        provider: connection.provider,
        baseUrl: connection.baseUrl,
        apiKey: connection.apiKey,
        model,
      });
      modelOk = probe.ok;
      modelMessage = probe.message;
    }

    return NextResponse.json({
      ok: true,
      models,
      modelOk,
      modelMessage,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection test failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
