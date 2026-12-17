import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { listProviderModels, probeLLMModel, resolveDraftConnection } from "@/lib/llm";
import { isLLMRole, isProviderId, type LLMRole } from "@/lib/llm-providers";

export const maxDuration = 120;

type ModelCheck = {
  purpose: "generation" | "review";
  model: string;
  ok: boolean;
  message: string;
};

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const role: LLMRole = isLLMRole(body.role) ? body.role : "text";
  const provider = isProviderId(body.provider) ? body.provider : null;
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";
  const reviewModel = role === "text" && typeof body.reviewModel === "string" ? body.reviewModel.trim() : "";
  const draftKey = typeof body.apiKey === "string" ? body.apiKey : "";

  if (!provider) {
    return NextResponse.json({ ok: false, models: [], error: "Choose a provider before testing." });
  }

  try {
    const connection = await resolveDraftConnection({ provider, baseUrl, apiKey: draftKey });
    const models = await listProviderModels(connection);
    if (body.listOnly === true) return NextResponse.json({ ok: true, models, checks: [] });

    if (body.scanModels === true) {
      if (!models.length) {
        return NextResponse.json({ ok: false, models, attempts: [], error: "The provider did not return any models to check. Verify the API key and provider URL." });
      }
      const candidates = Array.from(new Set([model, ...models].filter((candidate): candidate is string => Boolean(candidate && models.includes(candidate))))).slice(0, 8);
      const attempts: Array<{ model: string; ok: boolean; message: string }> = [];
      for (const candidate of candidates) {
        const check = await probeLLMModel({ ...connection, model: candidate }, 12_000);
        attempts.push({ model: candidate, ...check });
        if (check.ok) {
          return NextResponse.json({ ok: true, models, attempts, workingModel: candidate });
        }
      }
      return NextResponse.json({ ok: false, models, attempts, error: `None of the first ${attempts.length} available models completed a test request. Check the failures below, then retry or verify your API key and provider access.` });
    }

    if (!model) {
      return NextResponse.json({ ok: false, models, error: "Choose a model before testing." });
    }

    const selectedReviewModel = reviewModel || model;
    const selected = model === selectedReviewModel ? [model] : [model, selectedReviewModel];
    const results = await Promise.all(selected.map(async (selectedModel) => {
      if (!models.includes(selectedModel)) {
        return [selectedModel, { ok: false, message: "This model is not listed by the provider. Select an available model." }] as const;
      }
      return [selectedModel, await probeLLMModel({ ...connection, model: selectedModel })] as const;
    }));
    const byModel = new Map(results);
    const checks: ModelCheck[] = [{ purpose: "generation", model, ...byModel.get(model)! }];
    if (role === "text") {
      checks.push({ purpose: "review", model: selectedReviewModel, ...byModel.get(selectedReviewModel)! });
    }

    const allOk = checks.every((check) => check.ok);
    return NextResponse.json({
      ok: allOk,
      models,
      checks,
      error: allOk ? undefined : "One or more selected models are not usable. Review the results and choose a working model.",
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : "Connection failed",
    });
  }
}
