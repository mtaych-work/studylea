const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { spawnSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const backupsDir = "D:\\Workspace\\App_Projects\\StudyLea";

function readEnvVar(filePath, key) {
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    if (k !== key) continue;
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    return val;
  }
  return "";
}

function ask(rl, prompt) {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

async function main() {
  if (!fs.existsSync(backupsDir)) {
    console.error(`Backup folder not found: ${backupsDir}. Run backup-dev.cmd or backup-prod.cmd first.`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith(".dump"))
    .sort()
    .reverse();

  if (files.length === 0) {
    console.error(`No .dump files found in ${backupsDir}.`);
    process.exit(1);
  }

  const check = spawnSync("pg_restore", ["--version"], { stdio: "pipe", shell: false });
  if (check.status !== 0) {
    console.error("pg_restore was not found on your PATH.");
    console.error("Install PostgreSQL client tools (or add PostgreSQL's bin folder to PATH), then re-run this script.");
    process.exit(1);
  }

  console.log("\nAvailable backup files (newest first):");
  files.forEach((f, idx) => {
    const mb = (fs.statSync(path.join(backupsDir, f)).size / (1024 * 1024)).toFixed(2);
    console.log(`  [${idx + 1}] ${f} (${mb} MB)`);
  });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const idxRaw = await ask(rl, "\nEnter backup number to restore: ");
    const idx = parseInt(idxRaw.trim(), 10) - 1;
    if (!Number.isInteger(idx) || idx < 0 || idx >= files.length) {
      console.log("Invalid selection. Cancelled.");
      return;
    }
    const chosenFile = path.join(backupsDir, files[idx]);

    const targetRaw = (await ask(rl, "Restore target (type 'dev' or 'prod'): ")).trim().toLowerCase();
    if (targetRaw !== "dev" && targetRaw !== "prod") {
      console.log("Invalid target. Cancelled.");
      return;
    }

    const envFile = path.join(repoRoot, targetRaw === "prod" ? ".env.production" : ".env.local");
    if (!fs.existsSync(envFile)) {
      console.error(`Missing env file: ${path.basename(envFile)}`);
      process.exit(1);
    }

    const rawDbUrl = readEnvVar(envFile, "STUDYLEA_DATABASE_URL");
    if (!rawDbUrl) {
      console.error(`STUDYLEA_DATABASE_URL not found in ${path.basename(envFile)}.`);
      process.exit(1);
    }

    // Strip Prisma-only query parameters (like ?schema=public) that pg_restore rejects
    let dbUrl = rawDbUrl;
    try {
      const parsed = new URL(rawDbUrl);
      parsed.searchParams.delete("schema");
      dbUrl = parsed.toString();
    } catch {
      // Keep original URL if parsing fails
    }

    console.log(`\nWARNING: This will REPLACE tables in your ${targetRaw.toUpperCase()} database with:`);
    console.log(`  ${files[idx]}`);
    const confirm = (await ask(rl, "Type YES (all caps) to proceed: ")).trim();
    if (confirm !== "YES") {
      console.log("Restore cancelled.");
      return;
    }

    console.log(`\nRestoring into ${targetRaw.toUpperCase()} database...`);
    const result = spawnSync(
      "pg_restore",
      ["--clean", "--if-exists", "--no-owner", "--no-acl", "-d", dbUrl, chosenFile],
      { stdio: "inherit", shell: false },
    );

    if (result.error) {
      console.error(`Restore failed: ${result.error.message}`);
      process.exit(1);
    }
    if (result.status !== 0) {
      console.error(`pg_restore exited with code ${result.status}.`);
      process.exit(result.status || 1);
    }

    console.log("\nRestore complete!");
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
