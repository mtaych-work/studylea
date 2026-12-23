// Change history
// - 2026-12-23: Permanently deleting Deletion Records now removes each saved snapshot and reports how many linked records were purged together.
import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { deleteAccountDeletionLogs, listAccountDeletionLogs, restoreAccountDeletionLogs } from "@/lib/deletion-logs";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const logs = await listAccountDeletionLogs();
  return NextResponse.json({ logs });
}

export async function POST(req: Request) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Select at least one deletion record to restore." }, { status: 400 });
    }
    const result = await restoreAccountDeletionLogs(ids);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Restore deletion logs error:", error);
    return NextResponse.json({ error: "Could not restore the selected accounts." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Select at least one deletion record" }, { status: 400 });
    }
    const result = await deleteAccountDeletionLogs(ids);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Delete deletion logs error:", error);
    return NextResponse.json({ error: "Could not delete the selected records" }, { status: 500 });
  }
}
