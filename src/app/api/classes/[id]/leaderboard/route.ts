import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import {
  canViewClassroomLeaderboard,
  computeClassroomLeaderboard,
  parseTimeframe,
} from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const access = await canViewClassroomLeaderboard(
    params.id,
    session.user.id,
    session.user.role,
  );
  if (!access.allowed) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const url = new URL(request.url);
  const timeframe = parseTimeframe(url.searchParams.get("timeframe"));
  const data = await computeClassroomLeaderboard(params.id, timeframe);
  if (!data) {
    return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  }

  const myEntry = data.individualAll.find((e) => e.userId === session.user.id) ?? null;

  return NextResponse.json(
    {
      ...data,
      viewerRole: access.isAdmin ? "ADMIN" : access.isTutor ? "TUTOR" : "STUDENT",
      viewerUserId: session.user.id,
      myEntry,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
