import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { getLLMSettings, getProviderStates, isHostedDeployment, saveRoleAssignment } from "@/lib/llm";
import { LLM_ROLES, PROVIDER_PRESETS, isLLMRole, isProviderId, type LLMRole, type ProviderId } from "@/lib/llm-providers";

function roleFrom(value: unknown): LLMRole {
  return isLLMRole(value) ? value : "text";
}

/** Copilot signs in through the local SDK runtime, which the Vercel build does not include. */
function hiddenProviders(): ProviderId[] {
  return isHostedDeployment() ? ["copilot"] : [];
}

/** With ?role= also returns that role's assignment. Always returns the provider states and presets. */
export async function GET(req: Request) {
  const session = await getActiveSession();

  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const roleParam = new URL(req.url).searchParams.get("role");
  return NextResponse.json({
    settings: roleParam ? await getLLMSettings(roleFrom(roleParam)) : undefined,
    providers: await getProviderStates(),
    presets: PROVIDER_PRESETS,
    roles: LLM_ROLES,
    hiddenProviders: hiddenProviders(),
    environment: isHostedDeployment() ? "production" : "local",
  });
}

/** Saves which provider and model a role uses. Provider URLs and keys are saved through /api/llm-config/provider. */
export async function POST(req: Request) {
  const session = await getActiveSession();

  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { role: rawRole, provider, model, reviewModel } = await req.json();
    const role = roleFrom(rawRole);

    if (!isProviderId(provider) || hiddenProviders().includes(provider)) {
      return NextResponse.json({ error: "Choose a provider" }, { status: 400 });
    }
    if (typeof model !== "string" || !model.trim()) {
      return NextResponse.json({ error: "Model is required" }, { status: 400 });
    }

    const settings = await saveRoleAssignment({
      role,
      provider,
      model,
      reviewModel: typeof reviewModel === "string" ? reviewModel : undefined,
    });

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("LLM config error:", error);
    return NextResponse.json({ error: "Failed to save LLM configuration" }, { status: 500 });
  }
}

