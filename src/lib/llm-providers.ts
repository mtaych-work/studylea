// Client-safe provider presets. The api field selects the server-side adapter in llm-adapters.ts.
// Order is the priority order shown in the admin UI.

export type ProviderId = "copilot" | "openai" | "anthropic" | "nim" | "local";
export type ApiStyle = "openai-compatible" | "openai" | "copilot-sdk" | "anthropic";

/** text = course, lesson, and quiz generation and review. image = SVG illustrations and header designs. */
export type LLMRole = "text" | "image";

export const LLM_ROLES: Record<LLMRole, { label: string; description: string }> = {
  text: {
    label: "Course generation",
    description: "Writes courses, lessons, quizzes, and brain-break challenges, and reviews drafts.",
  },
  image: {
    label: "Image / illustration",
    description: "Writes the SVG illustrations and lesson header designs. Any text model that can write SVG works.",
  },
};

export interface ProviderPreset {
  label: string;
  baseUrl: string;
  model: string;
  needsApiKey: boolean;
  api: ApiStyle;
  /** Set to false when the provider is reached without an HTTP endpoint. Defaults to true. */
  usesBaseUrl?: boolean;
  /** The admin page offers a GitHub device-flow sign-in that stores the token as the key. */
  oauthSignIn?: boolean;
  /** Server environment variable used when no key is saved for this provider. */
  keyEnv?: string;
}

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  copilot: {
    label: "GitHub Copilot",
    baseUrl: "",
    model: "auto",
    needsApiKey: false,
    api: "copilot-sdk",
    usesBaseUrl: false,
    oauthSignIn: true,
  },
  openai: {
    label: "ChatGPT (OpenAI)",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1",
    needsApiKey: true,
    api: "openai",
    keyEnv: "OPENAI_API_KEY",
  },
  anthropic: {
    label: "Claude (Anthropic)",
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-sonnet-4-5",
    needsApiKey: true,
    api: "anthropic",
    keyEnv: "ANTHROPIC_API_KEY",
  },
  nim: {
    label: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    model: "meta/llama-3.1-8b-instruct",
    needsApiKey: true,
    api: "openai-compatible",
    keyEnv: "NVIDIA_API_KEY",
  },
  local: {
    label: "Local (Ollama / LM Studio)",
    baseUrl: "http://localhost:11434/v1",
    model: "llama3.2",
    needsApiKey: false,
    api: "openai-compatible",
  },
};

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && value in PROVIDER_PRESETS;
}

export function isLLMRole(value: unknown): value is LLMRole {
  return value === "text" || value === "image";
}

/** Which provider and model a role uses. */
export interface LLMSettings {
  role: LLMRole;
  provider: ProviderId;
  model: string;
  reviewModel: string;
  /** True when the image role has no saved assignment and uses the course-generation provider and model. */
  inherited: boolean;
}

/** Saved connection details for one provider. keySource says where the key comes from; the key itself is never sent to the client. */
export interface ProviderState {
  provider: ProviderId;
  baseUrl: string;
  keySource: "saved" | "environment" | "none";
}
