// Provider HTTP calls. Each adapter speaks one API style, so llm.ts can stay provider-neutral.
import { CopilotClient, approveAll } from "@microsoft/copilot-sdk";
import type { ApiStyle } from "@/lib/llm-providers";

export interface ChatRequest {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  timeoutMs: number;
}

export interface ChatAdapter {
  complete(request: ChatRequest): Promise<string>;
  listModels(options: { baseUrl: string; apiKey: string; timeoutMs: number }): Promise<string[]>;
}

async function providerError(res: Response): Promise<Error> {
  const detail = (await res.text().catch(() => "")).slice(0, 240);
  return new Error(`provider returned ${res.status} ${res.statusText}${detail ? `: ${detail}` : ""}`);
}

function authHeaders(apiKey: string): Record<string, string> {
  return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
}

function sortedIds(list: unknown): string[] {
  const items = Array.isArray(list) ? list : [];
  const ids: string[] = items.map((m: { id?: unknown }) => String(m?.id ?? "")).filter(Boolean);
  return ids.sort((a, b) => a.localeCompare(b));
}

interface OpenAIStyleOptions {
  /** Newer OpenAI models reject max_tokens and require max_completion_tokens. */
  maxTokensField: "max_tokens" | "max_completion_tokens";
  /** Some OpenAI reasoning models reject a custom temperature. */
  sendTemperature: boolean;
  modelsUrl: (baseUrl: string) => string;
}

function openAIStyle(options: OpenAIStyleOptions): ChatAdapter {
  return {
    async complete({ baseUrl, apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
      const sendRequest = async (tokenLimit: number, extraBody?: Record<string, unknown>) => {
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders(apiKey) },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            ...(options.sendTemperature ? { temperature: 0.7 } : {}),
            [options.maxTokensField]: tokenLimit,
            ...(extraBody ?? {}),
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        return res;
      };

      const readChoice = async (res: Response) => {
        const data = await res.json();
        const choice = data.choices?.[0];
        const content = choice?.message?.content;
        const reasoning = choice?.message?.reasoning_content;
        const finishReason = choice?.finish_reason ?? "none";
        const completionTokens = data.usage?.completion_tokens ?? "unknown";
        return { content, reasoning, finishReason, completionTokens };
      };

      const emptyChoiceError = (c: { finishReason: string; completionTokens: unknown; reasoning: unknown }) => {
        const reasoningNote = typeof c.reasoning === "string" ? `, reasoning_content ${c.reasoning.length} chars` : "";
        return new Error(
          `provider returned an empty response (finish_reason: ${c.finishReason}, completion_tokens: ${c.completionTokens}${reasoningNote})`,
        );
      };

      const firstRes = await sendRequest(maxTokens);
      if (!firstRes.ok) throw await providerError(firstRes);

      const first = await readChoice(firstRes);
      if (typeof first.content === "string" && first.content.trim()) {
        return first.content;
      }

      // Some reasoning models (e.g. NVIDIA NIM Nemotron/Qwen3) spend the entire
      // token budget in reasoning_content and return empty content with finish_reason: length.
      // Retry with thinking disabled first (when supported), then with a larger token budget.
      if (first.finishReason === "length" && typeof first.reasoning === "string") {
        const retryTokens = Math.min(Math.max(maxTokens * 2, 16384), 32768);
        if (options.maxTokensField === "max_tokens") {
          const noThinkRes = await sendRequest(retryTokens, {
            chat_template_kwargs: { enable_thinking: false },
          });
          if (noThinkRes.ok) {
            const noThink = await readChoice(noThinkRes);
            if (typeof noThink.content === "string" && noThink.content.trim()) {
              return noThink.content;
            }
          }
        }

        if (retryTokens > maxTokens) {
          const biggerRes = await sendRequest(retryTokens);
          if (biggerRes.ok) {
            const bigger = await readChoice(biggerRes);
            if (typeof bigger.content === "string" && bigger.content.trim()) {
              return bigger.content;
            }
            throw emptyChoiceError(bigger);
          }
        }
      }

      throw emptyChoiceError(first);
    },

    async listModels({ baseUrl, apiKey, timeoutMs }) {
      const res = await fetch(options.modelsUrl(baseUrl), {
        headers: authHeaders(apiKey),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw await providerError(res);
      const data = await res.json();
      // GitHub's catalog returns a bare array; OpenAI-style servers wrap it in { data }.
      return sortedIds(Array.isArray(data) ? data : data.data);
    },
  };
}

// Anthropic's native Messages API: x-api-key auth, a top-level system field, and text blocks in the reply.
const anthropic: ChatAdapter = {
  async complete({ baseUrl, apiKey, model, systemPrompt, userPrompt, maxTokens, timeoutMs }) {
    const res = await fetch(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw await providerError(res);

    const data = await res.json();
    const text = (Array.isArray(data.content) ? data.content : [])
      .filter((block: { type?: unknown }) => block?.type === "text")
      .map((block: { text?: unknown }) => String(block.text ?? ""))
      .join("");
    if (!text.trim()) {
      throw new Error(`provider returned an empty response (stop_reason: ${data.stop_reason ?? "none"})`);
    }
    return text;
  },

  async listModels({ baseUrl, apiKey, timeoutMs }) {
    const res = await fetch(`${baseUrl}/models?limit=1000`, {
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw await providerError(res);
    const data = await res.json();
    return sortedIds(data.data);
  },
};

// GitHub Copilot via the Copilot SDK. The apiKey is the GitHub token from the sign-in flow. When none is saved,
// the runtime uses the account logged in on this machine (for local development). baseUrl is unused.
// Tools are disabled so each request is a plain chat completion.
let copilotClient: { token: string; promise: Promise<CopilotClient> } | null = null;

function getCopilotClient(token: string): Promise<CopilotClient> {
  if (copilotClient?.token !== token) {
    const promise = (async () => {
      const github = token ? { token } : { useLoggedInUser: true };
      const client = new CopilotClient({ mode: "coding-agent", github });
      await client.start();
      return client;
    })();
    copilotClient = { token, promise };
    // Let the next request retry if the runtime failed to start.
    promise.catch(() => {
      if (copilotClient?.promise === promise) copilotClient = null;
    });
  }
  return copilotClient.promise;
}

const copilotSdk: ChatAdapter = {
  async complete({ apiKey, model, systemPrompt, userPrompt, timeoutMs }) {
    const client = await getCopilotClient(apiKey);
    const session = await client.createSession({
      model,
      permissions: { onRequest: approveAll },
      tools: { availableTools: [] },
      systemMessage: { mode: "replace", content: systemPrompt },
    });
    try {
      const reply = await session.sendAndWait(userPrompt, timeoutMs);
      const text = reply?.data.content ?? "";
      if (!text.trim()) throw new Error("Copilot returned an empty response");
      return text;
    } finally {
      await session.disconnect();
    }
  },

  async listModels({ apiKey }) {
    const client = await getCopilotClient(apiKey);
    return sortedIds(await client.listModels());
  },
};

export interface CopilotQuota {
  /** Premium requests included in the plan; -1 when unlimited. */
  entitlement: number;
  used: number;
  overage: number;
  remainingPercentage: number;
  resetDate: string | null;
  /** False when the account can no longer make premium requests. */
  canUse: boolean;
}

/** Reads the premium-request allowance for the signed-in account (empty token = account logged in on this machine). */
export async function getCopilotPremiumQuota(token: string): Promise<CopilotQuota | null> {
  const client = await getCopilotClient(token);
  const { quotaSnapshots } = await client.rpc.account.getQuota(token ? { gitHubToken: token } : {});
  const snapshot = quotaSnapshots.premium_interactions ?? quotaSnapshots.chat;
  if (!snapshot) return null;
  return {
    entitlement: snapshot.entitlementRequests,
    used: snapshot.usedRequests,
    overage: snapshot.overage,
    remainingPercentage: snapshot.remainingPercentage,
    resetDate: snapshot.resetDate ?? null,
    canUse: snapshot.remainingPercentage > 0,
  };
}

export const CHAT_ADAPTERS: Record<ApiStyle, ChatAdapter> = {
  "openai-compatible": openAIStyle({
    maxTokensField: "max_tokens",
    sendTemperature: true,
    modelsUrl: (baseUrl) => `${baseUrl}/models`,
  }),
  openai: openAIStyle({
    maxTokensField: "max_completion_tokens",
    sendTemperature: false,
    modelsUrl: (baseUrl) => `${baseUrl}/models`,
  }),
  "copilot-sdk": copilotSdk,
  anthropic,
};
