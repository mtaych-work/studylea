import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import { startGitHubDeviceFlow } from "@/lib/github-device-flow";

export async function POST() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await startGitHubDeviceFlow());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not start GitHub sign-in" }, { status: 500 });
  }
}
