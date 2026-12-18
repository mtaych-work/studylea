import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { getLandingPageUrl, saveLandingPageUrl } from "@/lib/landing-url";

async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

function isValidLandingUrl(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const landingPageUrl = await getLandingPageUrl();
  return NextResponse.json({ landingPageUrl });
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const raw = typeof body.landingPageUrl === "string" ? body.landingPageUrl.trim() : "";
    if (!isValidLandingUrl(raw)) {
      return NextResponse.json(
        { error: "Landing page URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }
    const landingPageUrl = await saveLandingPageUrl(raw);
    return NextResponse.json({ landingPageUrl });
  } catch (error) {
    console.error("Save landing page URL error:", error);
    return NextResponse.json({ error: "Could not save landing page URL" }, { status: 500 });
  }
}
