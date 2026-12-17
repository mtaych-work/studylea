import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { saveProviderSettings } from "@/lib/llm";
import { pollGitHubDeviceFlow } from "@/lib/github-device-flow";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  if (typeof body.deviceCode !== "string" || !body.deviceCode) {
    return NextResponse.json({ status: "error", message: "Start GitHub sign-in again." }, { status: 400 });
  }

  try {
    const result = await pollGitHubDeviceFlow(body.deviceCode);
    if (result.status !== "token") return NextResponse.json(result);

    // The token is the Copilot provider's key. Role assignments are not changed by signing in.
    const provider = await saveProviderSettings({ provider: "copilot", apiKey: result.token });
    return NextResponse.json({ status: "connected", provider });
  } catch (error) {
    console.error("GitHub sign-in error:", error);
    return NextResponse.json({ status: "error", message: "Could not complete GitHub sign-in. Try again." }, { status: 500 });
  }
}
