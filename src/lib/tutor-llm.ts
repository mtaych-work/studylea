import prisma from "@/lib/prisma";
import { decrypt, encrypt } from "@/lib/encryption";
import {
  PROVIDER_PRESETS,
  type LLMRole,
  type ProviderId,
  type ProviderState,
} from "@/lib/llm-providers";

const PROVIDER_IDS = Object.keys(PROVIDER_PRESETS) as ProviderId[];
import {
  callWithConfig,
  getLLMSettings,
  isHostedDeployment,
  listProviderModels,
  normalizeBaseUrl,
  resolveLLMConfig,
  resolveProviderConnection,
  settingsEnvironment,
  type LLMConfig,
  type LLMDebugContext,
  type ProviderConnection,
  type ProviderSettingsInput,
} from "@/lib/llm";

export type TutorLLMSource = "private" | "system";

export type ProviderShareRecord = {
  provider: ProviderId;
  isShared: boolean;
  recipientIds: string[];
};

export type TutorRoleAssignmentRecord = {
  role: LLMRole;
  source: TutorLLMSource;
  provider: ProviderId;
  model: string;
  reviewModel: string;
};

export type SharedSystemProviderInfo = {
  provider: ProviderId;
  label: string;
  keySource: "saved" | "env" | "none";
  defaultModel: string;
};

export function hiddenProviders(): ProviderId[] {
  return isHostedDeployment() ? ["copilot"] : [];
}

/** GitHub Copilot is never available to tutors (neither private nor shared). */
export function hiddenTutorProviders(): ProviderId[] {
  return ["copilot"];
}

/* -------------------------------------------------------------------------- */
/* Admin LLM Sharing helpers                                                  */
/* -------------------------------------------------------------------------- */

export async function getProviderShares(): Promise<ProviderShareRecord[]> {
  const environment = settingsEnvironment();
  const rows = await prisma.lLMProviderShare.findMany({
    where: { environment },
    include: { recipients: { select: { userId: true } } },
  });
  const byProvider = new Map(rows.map((r) => [r.provider, r]));

  return PROVIDER_IDS.map((provider) => {
    const row = byProvider.get(provider);
    return {
      provider,
      isShared: row?.isShared ?? false,
      recipientIds: row ? row.recipients.map((rec) => rec.userId) : [],
    };
  });
}

export async function saveProviderShare(input: {
  provider: ProviderId;
  isShared: boolean;
  recipientIds: string[];
}): Promise<ProviderShareRecord> {
  const environment = settingsEnvironment();
  const validRecipients = Array.from(new Set(input.recipientIds.map((id) => id.trim()).filter(Boolean)));

  const tutors =
    validRecipients.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: validRecipients }, role: "TUTOR" },
          select: { id: true },
        })
      : [];
  const tutorIds = tutors.map((t) => t.id);

  const share = await prisma.$transaction(async (tx) => {
    const upserted = await tx.lLMProviderShare.upsert({
      where: { environment_provider: { environment, provider: input.provider } },
      create: { environment, provider: input.provider, isShared: input.isShared },
      update: { isShared: input.isShared },
    });

    await tx.lLMProviderShareUser.deleteMany({ where: { shareId: upserted.id } });
    if (tutorIds.length > 0) {
      await tx.lLMProviderShareUser.createMany({
        data: tutorIds.map((userId) => ({ shareId: upserted.id, userId })),
        skipDuplicates: true,
      });
    }

    return upserted;
  });

  return {
    provider: input.provider,
    isShared: share.isShared,
    recipientIds: tutorIds,
  };
}

export async function isSystemProviderSharedWithTutor(
  tutorUserId: string,
  provider: ProviderId,
): Promise<boolean> {
  const environment = settingsEnvironment();
  const share = await prisma.lLMProviderShare.findUnique({
    where: { environment_provider: { environment, provider } },
    include: {
      recipients: {
        where: { userId: tutorUserId },
        select: { id: true },
      },
    },
  });
  return Boolean(share && share.isShared && share.recipients.length > 0);
}

export async function getSharedSystemProvidersForTutor(
  tutorUserId: string,
): Promise<SharedSystemProviderInfo[]> {
  const environment = settingsEnvironment();
  const hidden = new Set(hiddenTutorProviders());

  const shares = await prisma.lLMProviderShare.findMany({
    where: {
      environment,
      isShared: true,
      recipients: { some: { userId: tutorUserId } },
    },
  });

  const adminText = await getLLMSettings("text").catch(() => null);
  const result: SharedSystemProviderInfo[] = [];

  for (const share of shares) {
    const provider = share.provider as ProviderId;
    if (!PROVIDER_IDS.includes(provider) || hidden.has(provider)) continue;
    const preset = PROVIDER_PRESETS[provider];
    result.push({
      provider,
      label: preset.label,
      keySource: preset.needsApiKey ? "saved" : "none",
      defaultModel:
        adminText && adminText.provider === provider && adminText.model
          ? adminText.model
          : preset.model,
    });
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* Tutor Private Provider helpers (strictly isolated per userId)              */
/* -------------------------------------------------------------------------- */

function storedKeyOf(row: { apiKeyEncrypted: string; apiKeyIv: string } | null): string {
  if (!row || !row.apiKeyEncrypted || !row.apiKeyIv) return "";
  try {
    return decrypt(row.apiKeyEncrypted, row.apiKeyIv);
  } catch {
    return "";
  }
}

export async function getTutorPrivateProviderStates(userId: string): Promise<ProviderState[]> {
  const environment = settingsEnvironment();
  const rows = await prisma.tutorLLMProviderSettings.findMany({
    where: { userId, environment },
  });
  const byProvider = new Map(rows.map((r) => [r.provider, r]));

  return PROVIDER_IDS.map((provider) => {
    const row = byProvider.get(provider) ?? null;
    const preset = PROVIDER_PRESETS[provider];
    const hasSavedKey = Boolean(storedKeyOf(row));
    return {
      provider,
      baseUrl: row?.endpoint || preset.baseUrl,
      keySource: hasSavedKey ? "saved" : "none",
    };
  });
}

export async function resolveTutorPrivateProviderConnection(
  userId: string,
  provider: ProviderId,
): Promise<ProviderConnection> {
  const environment = settingsEnvironment();
  const preset = PROVIDER_PRESETS[provider];
  const row = await prisma.tutorLLMProviderSettings.findUnique({
    where: { userId_environment_provider: { userId, environment, provider } },
  });
  const savedKey = storedKeyOf(row);
  const baseUrl = normalizeBaseUrl(row?.endpoint || preset.baseUrl);
  return {
    provider,
    baseUrl,
    apiKey: savedKey,
    keySource: savedKey ? "saved" : "none",
  };
}

export async function resolveTutorDraftConnection(
  userId: string,
  draft: { provider: ProviderId; baseUrl?: string; apiKey?: string },
): Promise<ProviderConnection> {
  const saved = await resolveTutorPrivateProviderConnection(userId, draft.provider);
  const baseUrl = normalizeBaseUrl(draft.baseUrl || saved.baseUrl || PROVIDER_PRESETS[draft.provider].baseUrl);
  const typedKey = draft.apiKey?.trim() || "";
  if (typedKey) {
    return { provider: draft.provider, baseUrl, apiKey: typedKey, keySource: "saved" };
  }
  return { ...saved, baseUrl };
}

export async function saveTutorPrivateProviderSettings(
  userId: string,
  input: ProviderSettingsInput,
): Promise<ProviderState> {
  const environment = settingsEnvironment();
  const existing = await prisma.tutorLLMProviderSettings.findUnique({
    where: { userId_environment_provider: { userId, environment, provider: input.provider } },
  });

  const baseUrl = normalizeBaseUrl(
    input.baseUrl ?? existing?.endpoint ?? PROVIDER_PRESETS[input.provider].baseUrl,
  );

  let apiKeyEncrypted = existing?.apiKeyEncrypted ?? "";
  let apiKeyIv = existing?.apiKeyIv ?? "";
  if (input.apiKey && input.apiKey.trim()) {
    const encrypted = encrypt(input.apiKey.trim());
    apiKeyEncrypted = encrypted.encrypted;
    apiKeyIv = encrypted.iv;
  }

  await prisma.tutorLLMProviderSettings.upsert({
    where: { userId_environment_provider: { userId, environment, provider: input.provider } },
    create: {
      userId,
      environment,
      provider: input.provider,
      endpoint: baseUrl,
      apiKeyEncrypted,
      apiKeyIv,
    },
    update: {
      endpoint: baseUrl,
      apiKeyEncrypted,
      apiKeyIv,
    },
  });

  const states = await getTutorPrivateProviderStates(userId);
  return states.find((s) => s.provider === input.provider)!;
}

export async function clearTutorPrivateProviderKey(
  userId: string,
  provider: ProviderId,
): Promise<ProviderState> {
  const environment = settingsEnvironment();
  await prisma.tutorLLMProviderSettings.updateMany({
    where: { userId, environment, provider },
    data: { apiKeyEncrypted: "", apiKeyIv: "" },
  });
  const states = await getTutorPrivateProviderStates(userId);
  return states.find((s) => s.provider === provider)!;
}

export async function isTutorPrivateProviderConfigured(
  userId: string,
  provider: ProviderId,
): Promise<boolean> {
  const preset = PROVIDER_PRESETS[provider];
  const environment = settingsEnvironment();
  const row = await prisma.tutorLLMProviderSettings.findUnique({
    where: { userId_environment_provider: { userId, environment, provider } },
  });
  if (!row) return false;
  if (!preset.needsApiKey) return Boolean(row.endpoint?.trim() || preset.baseUrl);
  return Boolean(storedKeyOf(row));
}

export async function getConfiguredTutorPrivateProviders(
  userId: string,
): Promise<ProviderState[]> {
  const hidden = new Set(hiddenTutorProviders());
  const environment = settingsEnvironment();
  const rows = await prisma.tutorLLMProviderSettings.findMany({
    where: { userId, environment },
  });

  const result: ProviderState[] = [];
  for (const row of rows) {
    const provider = row.provider as ProviderId;
    if (!PROVIDER_IDS.includes(provider) || hidden.has(provider)) continue;
    const preset = PROVIDER_PRESETS[provider];
    const hasKey = Boolean(storedKeyOf(row));
    if (preset.needsApiKey && !hasKey) continue;
    result.push({
      provider,
      baseUrl: row.endpoint || preset.baseUrl,
      keySource: hasKey ? "saved" : "none",
    });
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Tutor Role Assignments & Priority Resolution                               */
/* -------------------------------------------------------------------------- */

export async function getTutorRoleAssignment(
  userId: string,
  role: LLMRole = "text",
): Promise<TutorRoleAssignmentRecord | null> {
  const environment = settingsEnvironment();
  const row = await prisma.tutorLLMRoleAssignment.findUnique({
    where: { userId_environment_role: { userId, environment, role } },
  });
  if (!row) return null;
  return {
    role,
    source: row.source === "system" ? "system" : "private",
    provider: row.provider as ProviderId,
    model: row.model,
    reviewModel: row.reviewModel,
  };
}

export async function saveTutorRoleAssignment(
  userId: string,
  input: {
    role: LLMRole;
    source: TutorLLMSource;
    provider: ProviderId;
    model: string;
    reviewModel?: string;
  },
): Promise<TutorRoleAssignmentRecord> {
  if (input.source === "system") {
    const allowed = await isSystemProviderSharedWithTutor(userId, input.provider);
    if (!allowed) {
      throw new Error("This System LLM is not shared with your account.");
    }
  } else {
    const configured = await isTutorPrivateProviderConfigured(userId, input.provider);
    if (!configured) {
      throw new Error("Configure your private API key/endpoint for this provider before selecting it.");
    }
  }

  const environment = settingsEnvironment();
  const saved = await prisma.tutorLLMRoleAssignment.upsert({
    where: { userId_environment_role: { userId, environment, role: input.role } },
    create: {
      userId,
      environment,
      role: input.role,
      source: input.source,
      provider: input.provider,
      model: input.model.trim(),
      reviewModel: (input.reviewModel ?? "").trim(),
    },
    update: {
      source: input.source,
      provider: input.provider,
      model: input.model.trim(),
      reviewModel: (input.reviewModel ?? "").trim(),
    },
  });

  return {
    role: input.role,
    source: saved.source === "system" ? "system" : "private",
    provider: saved.provider as ProviderId,
    model: saved.model,
    reviewModel: saved.reviewModel,
  };
}

/**
 * Resolves the active LLM config for a tutor or admin executing tutor-area generation.
 *
 * - ADMIN: uses ONLY Admin-configured LLMs (never accesses tutor private configs).
 * - TUTOR:
 *   1. Explicit tutor assignment (if still valid: private configured OR system still shared).
 *   2. Any configured private LLM owned by this tutor (private priority over system).
 *   3. Any Admin-shared System LLM assigned to this tutor.
 *   4. Otherwise throws an error blocking generation.
 */
export async function resolveTutorLLMConfig(
  userId: string,
  userRole: string,
  role: LLMRole = "text",
): Promise<LLMConfig & { source: TutorLLMSource }> {
  if (userRole === "ADMIN") {
    const adminConfig = await resolveLLMConfig(role);
    return { ...adminConfig, source: "system" };
  }

  const tryPrivate = async (provider: ProviderId, model: string, reviewModel: string) => {
    const configured = await isTutorPrivateProviderConfigured(userId, provider);
    if (!configured) return null;
    const conn = await resolveTutorPrivateProviderConnection(userId, provider);
    return {
      provider,
      baseUrl: conn.baseUrl,
      model: model || PROVIDER_PRESETS[provider].model,
      reviewModel,
      apiKey: conn.apiKey,
      source: "private" as const,
    };
  };

  const trySystem = async (provider: ProviderId, model: string, reviewModel: string) => {
    const allowed = await isSystemProviderSharedWithTutor(userId, provider);
    if (!allowed) return null;
    const conn = await resolveProviderConnection(provider);
    if (PROVIDER_PRESETS[provider].needsApiKey && !conn.apiKey) return null;
    return {
      provider,
      baseUrl: conn.baseUrl,
      model: model || PROVIDER_PRESETS[provider].model,
      reviewModel,
      apiKey: conn.apiKey,
      source: "system" as const,
    };
  };

  // 1. Check explicit assignment for this role (or text fallback when image role isn't explicitly set).
  const assignment =
    (await getTutorRoleAssignment(userId, role)) ??
    (role === "image" ? await getTutorRoleAssignment(userId, "text") : null);

  if (assignment) {
    const resolved =
      assignment.source === "private"
        ? await tryPrivate(assignment.provider, assignment.model, assignment.reviewModel)
        : await trySystem(assignment.provider, assignment.model, assignment.reviewModel);
    if (resolved) return resolved;
  }

  // 2. Priority fallback: tutor's own configured private providers.
  const privateProviders = await getConfiguredTutorPrivateProviders(userId);
  for (const p of privateProviders) {
    const resolved = await tryPrivate(p.provider, PROVIDER_PRESETS[p.provider].model, "");
    if (resolved) return resolved;
  }

  // 3. Fallback: Admin-shared System LLMs assigned to this tutor.
  const sharedSystem = await getSharedSystemProvidersForTutor(userId);
  for (const s of sharedSystem) {
    const resolved = await trySystem(s.provider, s.defaultModel, "");
    if (resolved) return resolved;
  }

  // 4. Hard block: no private LLM and no shared System LLM.
  throw new Error(
    "No LLM is configured for your account. Add your own private LLM in LLM Configuration, or ask an administrator to share a System LLM with you.",
  );
}

export async function safeListModelsForTutor(
  userId: string,
  userRole: string,
  source: TutorLLMSource,
  provider: ProviderId,
  fallbackModel?: string,
): Promise<string[]> {
  const presetModel = PROVIDER_PRESETS[provider].model;
  try {
    let conn: ProviderConnection;
    if (userRole === "ADMIN" || source === "system") {
      if (userRole !== "ADMIN") {
        const allowed = await isSystemProviderSharedWithTutor(userId, provider);
        if (!allowed) return [];
      }
      conn = await resolveProviderConnection(provider);
    } else {
      conn = await resolveTutorPrivateProviderConnection(userId, provider);
    }
    const live = await listProviderModels(conn);
    return Array.from(
      new Set([...(fallbackModel ? [fallbackModel] : []), ...live, ...(presetModel ? [presetModel] : [])].filter(Boolean)),
    );
  } catch {
    return Array.from(
      new Set([...(fallbackModel ? [fallbackModel] : []), ...(presetModel ? [presetModel] : [])].filter(Boolean)),
    );
  }
}

export async function callTutorLLM(
  userId: string,
  userRole: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 4000,
  debug: LLMDebugContext | null = null,
): Promise<string> {
  const config = await resolveTutorLLMConfig(userId, userRole, "text");
  return callWithConfig(config, config.model, systemPrompt, userPrompt, maxTokens, {
    ...(debug ?? { role: "text", stage: "generation" }),
    role: "text",
  });
}

export async function callTutorImageLLM(
  userId: string,
  userRole: string,
  systemPrompt: string,
  userPrompt: string,
  maxTokens = 4000,
  debug: LLMDebugContext | null = null,
): Promise<string> {
  const config = await resolveTutorLLMConfig(userId, userRole, "image");
  return callWithConfig(config, config.model, systemPrompt, userPrompt, maxTokens, {
    ...(debug ?? { role: "image", stage: "image" }),
    role: "image",
  });
}
