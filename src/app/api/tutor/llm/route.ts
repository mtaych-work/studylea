import { NextResponse } from "next/server";
import { getTutorSession } from "@/lib/tutor-classrooms";
import {
  getLLMSettings,
  getProviderStates,
  isHostedDeployment,
  listProviderModels,
  resolveProviderConnection,
  saveRoleAssignment,
} from "@/lib/llm";
import { PROVIDER_PRESETS, isProviderId, type ProviderId } from "@/lib/llm-providers";

function hiddenProviders(): ProviderId[] {
  return isHostedDeployment() ? ["copilot"] : [];
}

async function safeListModels(provider: ProviderId, fallbackModel?: string): Promise<string[]> {
  const presetModel = PROVIDER_PRESETS[provider].model;
  try {
    const connection = await resolveProviderConnection(provider);
    const live = await listProviderModels(connection);
    return Array.from(new Set([
      ...(fallbackModel ? [fallbackModel] : []),
      ...live,
      ...(presetModel ? [presetModel] : []),
    ].filter(Boolean)));
  } catch {
    return Array.from(new Set([
      ...(fallbackModel ? [fallbackModel] : []),
      ...(presetModel ? [presetModel] : []),
    ].filter(Boolean)));
  }
}

export async function GET(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const url = new URL(request.url);
    const providerParam = url.searchParams.get("provider");
    if (providerParam && isProviderId(providerParam) && !hiddenProviders().includes(providerParam)) {
      const models = await safeListModels(providerParam);
      return NextResponse.json({ provider: providerParam, models });
    }

    const [settings, providers] = await Promise.all([
      getLLMSettings("text"),
      getProviderStates(),
    ]);

    const hidden = new Set(hiddenProviders());
    const configured = providers.filter(
      (p) => !hidden.has(p.provider) && (p.provider === settings.provider || p.keySource !== "none" || !PROVIDER_PRESETS[p.provider].needsApiKey),
    );

    const availableProviders = await Promise.all(
      configured.map(async (p) => ({
        provider: p.provider,
        label: PROVIDER_PRESETS[p.provider].label,
        keySource: p.keySource,
        models: p.provider === settings.provider
          ? await safeListModels(p.provider, settings.model)
          : [PROVIDER_PRESETS[p.provider].model].filter(Boolean),
      })),
    );

    return NextResponse.json({
      assigned: {
        provider: settings.provider,
        providerLabel: PROVIDER_PRESETS[settings.provider].label,
        model: settings.model,
        reviewModel: settings.reviewModel,
      },
      availableProviders,
    });
  } catch (error) {
    console.error("Load tutor LLM config error:", error);
    return NextResponse.json({ error: "Could not load LLM configuration." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const provider = body.provider;
    const model = typeof body.model === "string" ? body.model.trim() : "";

    if (!isProviderId(provider) || hiddenProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a valid LLM provider." }, { status: 400 });
    }
    if (!model) {
      return NextResponse.json({ error: "Model name is required." }, { status: 400 });
    }

    const settings = await saveRoleAssignment({ role: "text", provider, model });
    return NextResponse.json({
      assigned: {
        provider: settings.provider,
        providerLabel: PROVIDER_PRESETS[settings.provider].label,
        model: settings.model,
      },
    });
  } catch (error) {
    console.error("Save tutor LLM config error:", error);
    return NextResponse.json({ error: "Could not update LLM model." }, { status: 500 });
  }
}
