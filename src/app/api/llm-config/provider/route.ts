import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { clearProviderKey, saveProviderSettings } from "@/lib/llm";
import { PROVIDER_PRESETS, isProviderId } from "@/lib/llm-providers";

/** Saves a provider's base URL and API key. Every role that uses the provider picks these up. */
export async function POST(req: Request) {
  const session = await getActiveSession();

  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { provider, baseUrl, apiKey, clearKey } = await req.json();

    if (!isProviderId(provider)) {
      return NextResponse.json({ error: "Choose a provider" }, { status: 400 });
    }
    if (clearKey === true) {
      return NextResponse.json({ provider: await clearProviderKey(provider) });
    }
    if (PROVIDER_PRESETS[provider].usesBaseUrl !== false && (typeof baseUrl !== "string" || !URL.canParse(baseUrl.trim()))) {
      return NextResponse.json({ error: "Base URL must be a valid URL" }, { status: 400 });
    }

    const state = await saveProviderSettings({
      provider,
      baseUrl: typeof baseUrl === "string" ? baseUrl : undefined,
      apiKey: typeof apiKey === "string" ? apiKey : undefined,
    });

    return NextResponse.json({ provider: state });
  } catch (error) {
    console.error("LLM provider config error:", error);
    return NextResponse.json({ error: "Failed to save provider configuration" }, { status: 500 });
  }
}
