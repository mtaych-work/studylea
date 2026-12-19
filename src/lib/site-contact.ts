import prisma from "@/lib/prisma";

export const DEFAULT_SUPPORT_EMAIL = "idealea.support@gmail.com";
export const DEFAULT_WEBSITE_URL = "https://studylea.vercel.app";
export const DEFAULT_SUPPORT_URL = "/support";
export const DEFAULT_TERMS_URL = "/terms";
export const DEFAULT_PRIVACY_URL = "/privacy";

export type SiteContactSettings = {
  supportEmail: string;
  websiteUrl: string;
  supportUrl: string;
  termsUrl: string;
  privacyUrl: string;
};

let ensured = false;

async function ensureSiteContactColumns() {
  if (ensured) return;
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "supportEmail" TEXT NOT NULL DEFAULT 'idealea.support@gmail.com';`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "websiteUrl" TEXT NOT NULL DEFAULT 'https://studylea.vercel.app';`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "supportUrl" TEXT NOT NULL DEFAULT '/support';`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "termsUrl" TEXT NOT NULL DEFAULT '/terms';`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "privacyUrl" TEXT NOT NULL DEFAULT '/privacy';`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "landingPageUrl" TEXT NOT NULL DEFAULT '/';`,
    );
    ensured = true;
  } catch {
    // Ignore if table doesn't exist yet or columns already exist
  }
}

export async function getSiteContactSettings(): Promise<SiteContactSettings> {
  try {
    await ensureSiteContactColumns();
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        supportEmail: string | null;
        websiteUrl: string | null;
        landingPageUrl: string | null;
        supportUrl: string | null;
        termsUrl: string | null;
        privacyUrl: string | null;
      }>
    >(
      `SELECT "supportEmail", "websiteUrl", "landingPageUrl", "supportUrl", "termsUrl", "privacyUrl" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`,
    );
    const row = rows[0];
    const fallbackWebsite =
      row?.websiteUrl?.trim() ||
      (row?.landingPageUrl?.trim() && row.landingPageUrl.trim() !== "/" ? row.landingPageUrl.trim() : "") ||
      DEFAULT_WEBSITE_URL;
    return {
      supportEmail: row?.supportEmail?.trim() || DEFAULT_SUPPORT_EMAIL,
      websiteUrl: fallbackWebsite,
      supportUrl: row?.supportUrl?.trim() || DEFAULT_SUPPORT_URL,
      termsUrl: row?.termsUrl?.trim() || DEFAULT_TERMS_URL,
      privacyUrl: row?.privacyUrl?.trim() || DEFAULT_PRIVACY_URL,
    };
  } catch {
    return {
      supportEmail: DEFAULT_SUPPORT_EMAIL,
      websiteUrl: DEFAULT_WEBSITE_URL,
      supportUrl: DEFAULT_SUPPORT_URL,
      termsUrl: DEFAULT_TERMS_URL,
      privacyUrl: DEFAULT_PRIVACY_URL,
    };
  }
}

export async function saveSiteContactSettings(
  input: SiteContactSettings,
): Promise<SiteContactSettings> {
  await ensureSiteContactColumns();
  const supportEmail = input.supportEmail.trim() || DEFAULT_SUPPORT_EMAIL;
  const websiteUrl = input.websiteUrl.trim() || DEFAULT_WEBSITE_URL;
  const supportUrl = input.supportUrl.trim() || DEFAULT_SUPPORT_URL;
  const termsUrl = input.termsUrl.trim() || DEFAULT_TERMS_URL;
  const privacyUrl = input.privacyUrl.trim() || DEFAULT_PRIVACY_URL;

  await prisma.appSettings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  await prisma.$executeRawUnsafe(
    `UPDATE "AppSettings" SET "supportEmail" = $1, "websiteUrl" = $2, "landingPageUrl" = $2, "supportUrl" = $3, "termsUrl" = $4, "privacyUrl" = $5, "updatedAt" = NOW() WHERE "id" = 1`,
    supportEmail,
    websiteUrl,
    supportUrl,
    termsUrl,
    privacyUrl,
  );
  return { supportEmail, websiteUrl, supportUrl, termsUrl, privacyUrl };
}
