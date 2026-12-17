import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { getLLMQuota, getProviderQuota } from "@/lib/llm";
import { isLLMRole, isProviderId, type LLMRole } from "@/lib/llm-providers";

/** ?provider= reads one provider's usage (used by the provider form). ?role= reads the provider a role uses. */
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const params = new URL(req.url).searchParams;
  const provider = params.get("provider");
  const role = params.get("role");
  const llmRole: LLMRole = isLLMRole(role) ? role : "text";
  try {
    const quota = isProviderId(provider) ? await getProviderQuota(provider) : await getLLMQuota(llmRole);
    return NextResponse.json({ quota });
  } catch (error) {
    console.error("Copilot quota error:", error);
    return NextResponse.json({ quota: null, error: "Could not read Copilot usage. Check the connection." }, { status: 500 });
  }
}
