import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

function loadEnvIfUnset(fileName: string) {
  const fullPath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(fullPath)) return;
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvIfUnset(".env.local");
loadEnvIfUnset(".env");

function printUsage() {
  console.error(
    [
      "Usage:",
      "  npm run db:create-admin -- <email> <password> [name]",
      "",
      "Or using environment variables:",
      "  ADMIN_EMAIL=<email> ADMIN_PASSWORD=<password> [ADMIN_NAME=<name>] npm run db:create-admin",
      "",
      "Notes:",
      "  - Password must be at least 8 characters.",
      "  - If the email already exists, the account is promoted to ADMIN and its password is updated.",
      "  - Loads STUDYLEA_DATABASE_URL from the environment, .env.local, or .env.",
    ].join("\n"),
  );
}

async function main() {
  const email = (process.argv[2] ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.argv[3] ?? process.env.ADMIN_PASSWORD ?? "";
  const nameArg = (process.argv[4] ?? process.env.ADMIN_NAME ?? "").trim();

  if (!email || !password) {
    printUsage();
    process.exit(1);
  }
  if (!email.includes("@")) {
    console.error(`Invalid email address: "${email}"`);
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }
  if (!process.env.STUDYLEA_DATABASE_URL) {
    console.error("Missing STUDYLEA_DATABASE_URL. Set it in your environment, .env.local, or .env.");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const hashedPassword = await bcrypt.hash(password, 12);
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, name: true } });

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: "ADMIN",
          password: hashedPassword,
          mustChangePassword: false,
          trialEndsAt: null,
          ...(nameArg ? { name: nameArg } : {}),
        },
      });
      console.log(`Updated existing account "${email}" to ADMIN (previous role: ${existing.role}).`);
    } else {
      const now = new Date();
      await prisma.user.create({
        data: {
          email,
          name: nameArg || "Admin",
          password: hashedPassword,
          role: "ADMIN",
          mustChangePassword: false,
          trialEndsAt: null,
          termsAcceptedAt: now,
          privacyAcceptedAt: now,
        },
      });
      console.log(`Created new ADMIN account "${email}".`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to create admin account:", err);
  process.exit(1);
});
