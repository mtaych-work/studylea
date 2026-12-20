import { NextResponse } from "next/server";
import { getTutorSession } from "@/lib/tutor-classrooms";
import {
  getLLMSettings,
  getProviderStates,
  resolveProviderConnection,
  saveRoleAssignment,
} from "@/lib/llm";
import { PROVIDER_PRESETS, isProviderId, type ProviderId } from "@/lib/llm-providers";
import {
  getConfiguredTutorPrivateProviders,
  getSharedSystemProvidersForTutor,
  hiddenProviders,
  hiddenTutorProviders,
  isSystemProviderSharedWithTutor,
  resolveTutorLLMConfig,
  safeListModelsForTutor,
  saveTutorRoleAssignment,
  type TutorLLMSource,
} from "@/lib/tutor-llm";

export async function GET(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const hidden = new Set(isAdmin ? hiddenProviders() : hiddenTutorProviders());

  try {
    const url = new URL(request.url);
    const providerParam = url.searchParams.get("provider");
    const sourceParam: TutorLLMSource = url.searchParams.get("source") === "system" ? "system" : "private";

    if (providerParam && isProviderId(providerParam) && !hidden.has(providerParam)) {
      const effectiveSource: TutorLLMSource = isAdmin ? "system" : sourceParam;
      if (!isAdmin && effectiveSource === "system") {
        const allowed = await isSystemProviderSharedWithTutor(session.user.id, providerParam);
        if (!allowed) {
          return NextResponse.json({ error: "This System LLM is not shared with your account." }, { status: 403 });
        }
      }
      const models = await safeListModelsForTutor(
        session.user.id,
        session.user.role,
        effectiveSource,
        providerParam,
      );
      return NextResponse.json({ source: effectiveSource, provider: providerParam, models });
    }

    if (isAdmin) {
      const [settings, providers] = await Promise.all([
        getLLMSettings("text"),
        getProviderStates(),
      ]);
      const configured = providers.filter(
        (p) =>
          !hidden.has(p.provider) &&
          (p.provider === settings.provider || p.keySource !== "none" || !PROVIDER_PRESETS[p.provider].needsApiKey),
      );
      const systemProviders = await Promise.all(
        configured.map(async (p) => ({
          source: "system" as const,
          provider: p.provider,
          label: PROVIDER_PRESETS[p.provider].label,
          keySource: p.keySource,
          models:
            p.provider === settings.provider
              ? await safeListModelsForTutor(session.user.id, "ADMIN", "system", p.provider, settings.model)
              : [PROVIDER_PRESETS[p.provider].model].filter(Boolean),
        })),
      );

      return NextResponse.json({
        canGenerate: systemProviders.length > 0,
        assigned: {
          source: "system" as const,
          provider: settings.provider,
          providerLabel: PROVIDER_PRESETS[settings.provider].label,
          model: settings.model,
          reviewModel: settings.reviewModel,
        },
        privateProviders: [],
        systemProviders,
        availableProviders: systemProviders,
      });
    }

    // TUTOR: strictly scoped to own private providers + Admin-shared system providers.
    const [privateStates, sharedSystem] = await Promise.all([
      getConfiguredTutorPrivateProviders(session.user.id),
      getSharedSystemProvidersForTutor(session.user.id),
    ]);

    let activeConfig: Awaited<ReturnType<typeof resolveTutorLLMConfig>> | null = null;
    try {
      activeConfig = await resolveTutorLLMConfig(session.user.id, "TUTOR", "text");
    } catch {
      activeConfig = null;
    }

    const privateProviders = await Promise.all(
      privateStates.map(async (p) => ({
        source: "private" as const,
        provider: p.provider,
        label: PROVIDER_PRESETS[p.provider].label,
        keySource: p.keySource,
        models:
          activeConfig && activeConfig.source === "private" && activeConfig.provider === p.provider
            ? await safeListModelsForTutor(session.user.id, "TUTOR", "private", p.provider, activeConfig.model)
            : [PROVIDER_PRESETS[p.provider].model].filter(Boolean),
      })),
    );

    const systemProviders = await Promise.all(
      sharedSystem.map(async (s) => ({
        source: "system" as const,
        provider: s.provider,
        label: s.label,
        keySource: s.keySource,
        models:
          activeConfig && activeConfig.source === "system" && activeConfig.provider === s.provider
            ? await safeListModelsForTutor(session.user.id, "TUTOR", "system", s.provider, activeConfig.model)
            : [s.defaultModel].filter(Boolean),
      })),
    );

    const availableProviders = [...privateProviders, ...systemProviders];

    return NextResponse.json({
      canGenerate: Boolean(activeConfig && availableProviders.length > 0),
      assigned: activeConfig
        ? {
            source: activeConfig.source,
            provider: activeConfig.provider,
            providerLabel: PROVIDER_PRESETS[activeConfig.provider].label,
            model: activeConfig.model,
            reviewModel: activeConfig.reviewModel,
          }
        : null,
      privateProviders,
      systemProviders,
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

  const isAdmin = session.user.role === "ADMIN";
  const hidden = new Set(isAdmin ? hiddenProviders() : hiddenTutorProviders());

  try {
    const body = await request.json();
    const provider = body.provider as ProviderId;
    const model = typeof body.model === "string" ? body.model.trim() : "";
    const source: TutorLLMSource = body.source === "system" ? "system" : "private";

    if (!isProviderId(provider) || hidden.has(provider)) {
      return NextResponse.json({ error: "Choose a valid LLM provider." }, { status: 400 });
    }
    if (!model) {
      return NextResponse.json({ error: "Model name is required." }, { status: 400 });
    }

    if (isAdmin) {
      // Admins only update Admin-configured LLM assignments.
      const conn = await resolveProviderConnection(provider);
      if (PROVIDER_PRESETS[provider].needsApiKey && !conn.apiKey) {
        return NextResponse.json({ error: "Configure this provider in Admin AI Providers first." }, { status: 400 });
      }
      const settings = await saveRoleAssignment({ role: "text", provider, model });
      return NextResponse.json({
        assigned: {
          source: "system" as const,
          provider: settings.provider,
          providerLabel: PROVIDER_PRESETS[settings.provider].label,
          model: settings.model,
        },
      });
    }

    const saved = await saveTutorRoleAssignment(session.user.id, {
      role: "text",
      source,
      provider,
      model,
    });
    return NextResponse.json({
      assigned: {
        source: saved.source,
        provider: saved.provider,
        providerLabel: PROVIDER_PRESETS[saved.provider].label,
        model: saved.model,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update LLM model.";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
