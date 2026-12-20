import prisma from "@/lib/prisma";
import { decrypt, encrypt } from "@/lib/encryption";
import { PROVIDER_PRESETS, isProviderId, type LLMRole, type LLMSettings, type ProviderId, type ProviderState } from "@/lib/llm-providers";
import { CHAT_ADAPTERS, getCopilotPremiumQuota, type CopilotQuota } from "@/lib/llm-adapters";

const MODEL_LIST_TIMEOUT_MS = 30_000;
const LLM_REQUEST_TIMEOUT_MS = 300_000;

export interface LLMConfig {
  provider: ProviderId;
  baseUrl: string;
  model: string;
  reviewModel: string;
  apiKey: string;
}

export interface ProviderConnection {
  provider: ProviderId;
  baseUrl: string;
  apiKey: string;
  keySource: ProviderState["keySource"];
}

export interface ProviderSettingsInput {
  provider: ProviderId;
  baseUrl?: string;
  /** Omit or leave empty to keep the stored key. */
  apiKey?: string;
}

export interface RoleAssignmentInput {
  role: LLMRole;
  provider: ProviderId;
  model: string;
  reviewModel?: string;
}

// Accepts a base URL, and also strips a full /chat/completions URL saved by an earlier version.
export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
}

/** Stored key wins; otherwise the provider's server environment variable (for example NVIDIA_API_KEY) is used. */
function envApiKey(provider: ProviderId): string {
  const name = PROVIDER_PRESETS[provider].keyEnv;
  return name ? process.env[name] ?? "" : "";
}

/** Vercel sets VERCEL on the hosted site, so its settings are kept apart from the PC's. */
export function isHostedDeployment(): boolean {
  return Boolean(process.env.VERCEL);
}

type SettingsEnvironment = "local" | "production";

export function settingsEnvironment(): SettingsEnvironment {
  return isHostedDeployment() ? "production" : "local";
}

let migration: Promise<void> | undefined;

/** Copies settings saved before providers and roles were split. Idempotent, so repeated runs change nothing. */
async function migrateLegacyConfig(): Promise<void> {
  for (const role of ["text", "image"] as LLMRole[]) {
    const legacy = await prisma.lLMConfig.findFirst({ where: { isActive: true, role } });
    if (!legacy || !isProviderId(legacy.provider)) continue;
    const provider = legacy.provider;
    const providerKey = { environment_provider: { environment: "local", provider } };

    const existing = await prisma.lLMProviderSettings.findUnique({ where: providerKey });
    const keyPatch = legacy.apiKeyEncrypted && !existing?.apiKeyEncrypted
      ? { apiKeyEncrypted: legacy.apiKeyEncrypted, apiKeyIv: legacy.apiKeyIv }
      : {};
    const endpointPatch = legacy.endpoint && !existing?.endpoint ? { endpoint: legacy.endpoint } : {};
    if (Object.keys(keyPatch).length || Object.keys(endpointPatch).length) {
      await prisma.lLMProviderSettings.upsert({
        where: providerKey,
        create: { environment: "local", provider, endpoint: legacy.endpoint ?? "", ...keyPatch },
        update: { ...endpointPatch, ...keyPatch },
      });
    }

    await prisma.lLMRoleAssignment.upsert({
      where: { environment_role: { environment: "local", role } },
      create: { environment: "local", role, provider, model: legacy.model, reviewModel: role === "text" ? legacy.reviewModel : "" },
      update: {},
    });
  }
}

/** The first hosted run copies the PC's saved settings, so the site starts with the same setup. Runs only while the hosted site has no role assignments. */
async function seedProductionFromLocal(): Promise<void> {
  if ((await prisma.lLMRoleAssignment.count({ where: { environment: "production" } })) > 0) return;
  const [roles, providers] = await Promise.all([
    prisma.lLMRoleAssignment.findMany({ where: { environment: "local" } }),
    prisma.lLMProviderSettings.findMany({ where: { environment: "local" } }),
  ]);
  if (!roles.length) return;
  await prisma.lLMProviderSettings.createMany({
    data: providers.map(({ provider, endpoint, apiKeyEncrypted, apiKeyIv }) => ({
      environment: "production",
      provider,
      endpoint,
      apiKeyEncrypted,
      apiKeyIv,
    })),
    skipDuplicates: true,
  });
  await prisma.lLMRoleAssignment.createMany({
    data: roles.map(({ role, provider, model, reviewModel }) => ({
      environment: "production",
      role,
      provider,
      model,
      reviewModel,
    })),
    skipDuplicates: true,
  });
}

function ensureMigrated(): Promise<void> {
  migration ??= (async () => {
    await migrateLegacyConfig();
    if (isHostedDeployment()) await seedProductionFromLocal();
  })().catch((error) => {
    migration = undefined;
    throw error;
  });
  return migration;
}

function storedKey(row: { apiKeyEncrypted: string; apiKeyIv: string } | null): string {
  if (!row?.apiKeyEncrypted) return "";
  try {
    return decrypt(row.apiKeyEncrypted, row.apiKeyIv);
  } catch {
    throw new Error("The saved API key could not be decrypted. Re-enter it on the AI Providers page.");
  }
}

/** Saved key wins; otherwise the provider's server environment variable (for example NVIDIA_API_KEY) is used. */
export async function resolveProviderConnection(provider: ProviderId): Promise<ProviderConnection> {
  await ensureMigrated();
  const row = await prisma.lLMProviderSettings.findUnique({
    where: { environment_provider: { environment: settingsEnvironment(), provider } },
  });
  const saved = storedKey(row);
  const fromEnv = saved ? "" : envApiKey(provider);
  return {
    provider,
    baseUrl: normalizeBaseUrl(row?.endpoint || PROVIDER_PRESETS[provider].baseUrl),
    apiKey: saved || fromEnv,
    keySource: saved ? "saved" : fromEnv ? "environment" : "none",
  };
}

/** Typed values from a form win; blanks fall back to the saved provider settings. */
export async function resolveDraftConnection(draft: { provider: ProviderId; baseUrl?: string; apiKey?: string }): Promise<ProviderConnection> {
  const saved = await resolveProviderConnection(draft.provider);
  const typedBaseUrl = draft.baseUrl?.trim();
  const typedKey = draft.apiKey?.trim();
  return {
    ...saved,
    baseUrl: typedBaseUrl ? normalizeBaseUrl(typedBaseUrl) : saved.baseUrl,
    apiKey: typedKey || saved.apiKey,
  };
}

export async function getProviderStates(): Promise<ProviderState[]> {
  return Promise.all(
    (Object.keys(PROVIDER_PRESETS) as ProviderId[]).map(async (provider) => {
      const connection = await resolveProviderConnection(provider);
      return { provider, baseUrl: connection.baseUrl, keySource: connection.keySource };
    }),
  );
}

interface RoleAssignment {
  provider: ProviderId;
  model: string;
  reviewModel: string;
  inherited: boolean;
}

/** The image role has no assignment until one is saved, and then uses the course-generation provider and model. */
async function resolveAssignment(role: LLMRole): Promise<RoleAssignment> {
  await ensureMigrated();
  const row = await prisma.lLMRoleAssignment.findUnique({
    where: { environment_role: { environment: settingsEnvironment(), role } },
  });
  if (!row) {
    if (role === "image") return { ...(await resolveAssignment("text")), inherited: true };
    return { provider: "local", model: PROVIDER_PRESETS.local.model, reviewModel: "", inherited: false };
  }
  const provider: ProviderId = isProviderId(row.provider) ? row.provider : "local";
  // Copilot needs the PC's SDK runtime, so the hosted site uses course generation for any other role saved with it.
  if (isHostedDeployment() && provider === "copilot" && role !== "text") {
    return { ...(await resolveAssignment("text")), inherited: true };
  }
  return {
    provider,
    model: row.model || PROVIDER_PRESETS[provider].model,
    reviewModel: row.reviewModel,
    inherited: false,
  };
}

export async function resolveLLMConfig(role: LLMRole = "text"): Promise<LLMConfig> {
  const assignment = await resolveAssignment(role);
  const connection = await resolveProviderConnection(assignment.provider);
  return {
    provider: assignment.provider,
    baseUrl: connection.baseUrl,
    model: assignment.model,
    reviewModel: assignment.reviewModel,
    apiKey: connection.apiKey,
  };
}

export async function getLLMSettings(role: LLMRole = "text"): Promise<LLMSettings> {
  const assignment = await resolveAssignment(role);
  return {
    role,
    provider: assignment.provider,
    model: assignment.model,
    reviewModel: assignment.reviewModel,
    inherited: assignment.inherited,
  };
}

export async function saveProviderSettings(input: ProviderSettingsInput): Promise<ProviderState> {
  await ensureMigrated();
  const endpoint = PROVIDER_PRESETS[input.provider].usesBaseUrl === false ? "" : normalizeBaseUrl(input.baseUrl ?? "");
  const key = input.apiKey?.trim() ? encrypt(input.apiKey.trim()) : null;
  const keyFields = key ? { apiKeyEncrypted: key.encrypted, apiKeyIv: key.iv } : {};
  await prisma.lLMProviderSettings.upsert({
    where: { environment_provider: { environment: settingsEnvironment(), provider: input.provider } },
    create: { environment: settingsEnvironment(), provider: input.provider, endpoint, ...keyFields },
    update: { endpoint, ...keyFields },
  });
  const connection = await resolveProviderConnection(input.provider);
  return { provider: input.provider, baseUrl: connection.baseUrl, keySource: connection.keySource };
}

/** Removes a provider's saved key (for Copilot, the GitHub token) for the current environment. */
export async function clearProviderKey(provider: ProviderId): Promise<ProviderState> {
  await ensureMigrated();
  await prisma.lLMProviderSettings.updateMany({
    where: { environment: settingsEnvironment(), provider },
    data: { apiKeyEncrypted: "", apiKeyIv: "" },
  });
  const connection = await resolveProviderConnection(provider);
  return { provider, baseUrl: connection.baseUrl, keySource: connection.keySource };
}

export async function saveRoleAssignment(input: RoleAssignmentInput): Promise<LLMSettings> {
  await ensureMigrated();
  const data = {
    provider: input.provider,
    model: input.model.trim(),
    reviewModel: input.role === "text" ? input.reviewModel?.trim() ?? "" : "",
  };
  await prisma.lLMRoleAssignment.upsert({
    where: { environment_role: { environment: settingsEnvironment(), role: input.role } },
    create: { environment: settingsEnvironment(), role: input.role, ...data },
    update: data,
  });
  return getLLMSettings(input.role);
}


/** Premium request usage for a provider. Only GitHub Copilot reports it. */
export async function getProviderQuota(provider: ProviderId): Promise<CopilotQuota | null> {
  if (provider !== "copilot") return null;
  const connection = await resolveProviderConnection("copilot");
  return getCopilotPremiumQuota(connection.apiKey);
}

/** Premium request usage for the provider that the role uses. */
export async function getLLMQuota(role: LLMRole = "text"): Promise<CopilotQuota | null> {
  const assignment = await resolveAssignment(role);
  return getProviderQuota(assignment.provider);
}

export async function listProviderModels(connection: ProviderConnection): Promise<string[]> {
  return CHAT_ADAPTERS[PROVIDER_PRESETS[connection.provider].api].listModels({
    baseUrl: connection.baseUrl,
    apiKey: connection.apiKey,
    timeoutMs: MODEL_LIST_TIMEOUT_MS,
  });
}

/** Sends a tiny request to one model. Used by the connection test on the AI Provider page. */
export async function probeLLMModel(
  draft: { provider: ProviderId; baseUrl: string; apiKey: string; model: string },
  timeoutMs = 30_000,
): Promise<{ ok: boolean; message: string }> {
  try {
    await CHAT_ADAPTERS[PROVIDER_PRESETS[draft.provider].api].complete({
      baseUrl: normalizeBaseUrl(draft.baseUrl),
      apiKey: draft.apiKey,
      model: draft.model,
      systemPrompt: "Connection test. Reply with one short word.",
      userPrompt: "Ready?",
      maxTokens: 512,
      timeoutMs,
    });
    return { ok: true, message: "Ready to use." };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "The model test failed.";
    if (/\b503\b/.test(detail)) {
      return { ok: false, message: "Provider temporarily unavailable (HTTP 503). Retry shortly, or select another model if this keeps happening." };
    }
    return { ok: false, message: detail };
  }
}

export type LLMDebugContext = {
  role: "text" | "review" | "image";
  stage: string;
  generationJobId?: string | null;
};

async function debugEnabled(): Promise<boolean> {
  try {
    const settings = await prisma.appSettings.findUnique({
      where: { id: 1 },
      select: { debugGenerationPrompts: true },
    });
    return settings?.debugGenerationPrompts === true;
  } catch {
    return false;
  }
}

/** Sends a system and user prompt through a named model on the role's provider. */
export async function callWithConfig(
  config: LLMConfig,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number,
  debug: { role: "text" | "review" | "image"; stage: string; generationJobId?: string | null } | null = null,
): Promise<string> {
  const preset = PROVIDER_PRESETS[config.provider];
  if (preset.needsApiKey && !config.apiKey) {
    throw new Error(
      `LLM model "${model}" (${config.provider}) could not run: no API key is set for ${preset.label}. Add one on the AI Provider page${preset.keyEnv ? ` or set ${preset.keyEnv}` : ""}.`,
    );
  }

  const startedAt = Date.now();
  const enabled = debug ? await debugEnabled() : false;
  if (enabled && debug) {
    console.info("[Idealea LLM DEBUG] request", JSON.stringify({
      generationJobId: debug.generationJobId ?? null,
      role: debug.role,
      stage: debug.stage,
      provider: config.provider,
      model,
      systemPrompt,
      userPrompt,
    }, null, 2));
  }

  try {
    const response = await CHAT_ADAPTERS[preset.api].complete({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model,
      systemPrompt,
      userPrompt,
      maxTokens,
      timeoutMs: LLM_REQUEST_TIMEOUT_MS,
    });
    if (enabled && debug) {
      console.info("[Idealea LLM DEBUG] response", JSON.stringify({
        generationJobId: debug.generationJobId ?? null,
        role: debug.role,
        stage: debug.stage,
        provider: config.provider,
        model,
        durationMs: Date.now() - startedAt,
        response,
      }, null, 2));
    }
    return response;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown request error";
    if (enabled && debug) {
      console.error("[Idealea LLM DEBUG] error", JSON.stringify({
        generationJobId: debug.generationJobId ?? null,
        role: debug.role,
        stage: debug.stage,
        provider: config.provider,
        model,
        durationMs: Date.now() - startedAt,
        error: detail,
      }, null, 2));
    }
    if (/\b503\b/.test(detail)) {
      throw new Error(
        `LLM model "${model}" (${config.provider}) is temporarily unavailable (HTTP 503). Open Admin → AI Provider and click Test connection. If this model fails, select another available model; if it passes, wait a few minutes and retry.`,
      );
    }
    throw new Error(`LLM model "${model}" (${config.provider}) failed: ${detail}`);
  }
}

/** Sends a generation request using the configured course-generation model. */
export async function callActiveLLM(systemPrompt: string, userPrompt: string, maxTokens = 4000, debug: LLMDebugContext | null = null): Promise<string> {
  const config = await resolveLLMConfig("text");
  return callWithConfig(config, config.model, systemPrompt, userPrompt, maxTokens, { ...(debug ?? { role: "text", stage: "generation" }), role: "text" });
}

/** Sends an independent review request using the configured review model (or generation model fallback). */
export async function callReviewLLM(systemPrompt: string, userPrompt: string, maxTokens = 4000, debug: LLMDebugContext | null = null): Promise<string> {
  const config = await resolveLLMConfig("text");
  return callWithConfig(config, config.reviewModel || config.model, systemPrompt, userPrompt, maxTokens, { ...(debug ?? { role: "review", stage: "review" }), role: "review" });
}

/** Sends an SVG illustration or header request using the configured image model. */
export async function callImageLLM(systemPrompt: string, userPrompt: string, maxTokens = 4000, debug: LLMDebugContext | null = null): Promise<string> {
  const config = await resolveLLMConfig("image");
  return callWithConfig(config, config.model, systemPrompt, userPrompt, maxTokens, { ...(debug ?? { role: "image", stage: "image" }), role: "image" });
}
