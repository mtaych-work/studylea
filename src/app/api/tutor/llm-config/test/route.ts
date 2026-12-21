import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { listProviderModels, probeLLMModel, resolveProviderConnection } from "@/lib/llm";
import { isProviderId } from "@/lib/llm-providers";
import {
  hiddenTutorProviders,
  isSystemProviderSharedWithTutor,
  resolveTutorDraftConnection,
} from "@/lib/tutor-llm";

export const maxDuration = 120;

type ModelCheck = {
  purpose: "generation";
  model: string;
  ok: boolean;
  message: string;
};

async function tutorOnlySession() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "TUTOR") return null;
  return session;
}

export async function POST(req: Request) {
  const session = await tutorOnlySession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await req.json().catch(() => ({}));
    const provider = body.provider;
    const source = body.source === "system" ? "system" : "private";
    const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : undefined;
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : undefined;
    const model = typeof body.model === "string" ? body.model.trim() : "";

    if (!isProviderId(provider) || hiddenTutorProviders().includes(provider)) {
      return NextResponse.json({ ok: false, models: [], error: "Choose a valid provider." }, { status: 400 });
    }

    let connection;
    if (source === "system") {
      const allowed = await isSystemProviderSharedWithTutor(session.user.id, provider);
      if (!allowed) {
        return NextResponse.json(
          { ok: false, models: [], error: "This System LLM is not shared with your account." },
          { status: 403 },
        );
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
    if (body.listOnly === true) {
      return NextResponse.json({ ok: true, models, checks: [] });
    }

    if (body.scanModels === true) {
      if (!models.length) {
        return NextResponse.json({
          ok: false,
          models,
          attempts: [],
          error: "The provider did not return any models to check. Verify the API key and provider URL.",
        });
      }
      const candidates = Array.from(
        new Set(
          [model, ...models].filter(
            (candidate): candidate is string => Boolean(candidate && models.includes(candidate)),
          ),
        ),
      ).slice(0, 8);
      const attempts: Array<{ model: string; ok: boolean; message: string }> = [];
      for (const candidate of candidates) {
        const check = await probeLLMModel({ ...connection, model: candidate }, 12_000);
        attempts.push({ model: candidate, ...check });
        if (check.ok) {
          return NextResponse.json({ ok: true, models, attempts, workingModel: candidate });
        }
      }
      return NextResponse.json({
        ok: false,
        models,
        attempts,
        error: `None of the first ${attempts.length} available models completed a test request. Check the failures below, then retry or verify your API key and provider access.`,
      });
    }

    if (!model) {
      return NextResponse.json({
        ok: true,
        models,
        checks: [],
      });
    }

    const probe = models.includes(model)
      ? await probeLLMModel({
          provider: connection.provider,
          baseUrl: connection.baseUrl,
          apiKey: connection.apiKey,
          model,
        })
      : { ok: false, message: "This model is not listed by the provider. Select an available model." };

    const checks: ModelCheck[] = [{ purpose: "generation", model, ...probe }];
    return NextResponse.json({
      ok: probe.ok,
      models,
      checks,
      modelOk: probe.ok,
      modelMessage: probe.message,
      error: probe.ok ? undefined : "The selected model is not usable. Review the result and choose a working model.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connection test failed.";
    return NextResponse.json({ ok: false, models: [], error: message }, { status: 400 });
  }
}
