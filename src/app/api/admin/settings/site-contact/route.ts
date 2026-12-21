import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { getSiteContactSettings, saveSiteContactSettings } from "@/lib/site-contact";

async function isAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN";
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isValidUrlOrPath(value: string, allowRelative = true): boolean {
  if (!value) return false;
  if (allowRelative && value.startsWith("/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const settings = await getSiteContactSettings();
  return NextResponse.json(settings);
}

export async function PUT(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const supportEmail = typeof body.supportEmail === "string" ? body.supportEmail.trim() : "";
    const websiteUrl = typeof body.websiteUrl === "string" ? body.websiteUrl.trim() : "";
    const supportUrl = typeof body.supportUrl === "string" ? body.supportUrl.trim() : "";
    const termsUrl = typeof body.termsUrl === "string" ? body.termsUrl.trim() : "";
    const privacyUrl = typeof body.privacyUrl === "string" ? body.privacyUrl.trim() : "";
    const guideUrl = typeof body.guideUrl === "string" ? body.guideUrl.trim() : "/guide";

    if (!isValidEmail(supportEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid support email address." },
        { status: 400 },
      );
    }
    if (!isValidUrlOrPath(websiteUrl, true)) {
      return NextResponse.json(
        { error: "Website URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }
    if (!isValidUrlOrPath(supportUrl, true)) {
      return NextResponse.json(
        { error: "Support URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }
    if (!isValidUrlOrPath(termsUrl, true)) {
      return NextResponse.json(
        { error: "Terms of Use URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }
    if (!isValidUrlOrPath(privacyUrl, true)) {
      return NextResponse.json(
        { error: "Privacy URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }
    if (!isValidUrlOrPath(guideUrl, true)) {
      return NextResponse.json(
        { error: "User Manual URL must start with https://, http://, or /." },
        { status: 400 },
      );
    }

    const saved = await saveSiteContactSettings({
      supportEmail,
      websiteUrl,
      supportUrl,
      termsUrl,
      privacyUrl,
      guideUrl,
    });
    return NextResponse.json(saved);
  } catch (error) {
    console.error("Save site contact settings error:", error);
    return NextResponse.json({ error: "Could not save contact and site URL settings" }, { status: 500 });
  }
}
