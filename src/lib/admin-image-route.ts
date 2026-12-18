import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";

/**
 * Shared wrapper for admin image endpoints (visual, header, enhancement drafts).
 * Handles the admin check and maps unexpected model failures to one 502 shape.
 */
export async function handleAdminImageRequest(label: string, work: () => Promise<NextResponse>): Promise<NextResponse> {
  const session = await getActiveSession();
  if (!session || session.user.role?.toUpperCase() !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return await work();
  } catch (error) {
    const detail = error instanceof Error ? error.message : `Unknown ${label} error`;
    console.error(`${label} failed:`, detail);
    return NextResponse.json({ error: detail }, { status: 502 });
  }
}
