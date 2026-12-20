const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const target = (process.argv[2] || "").toLowerCase();
if (target !== "dev" && target !== "prod") {
  console.error("Usage: node scripts/backup-db.js <dev|prod>");
  process.exit(1);
}

const repoRoot = path.resolve(__dirname, "..");
const envFile = path.join(repoRoot, target === "prod" ? ".env.production" : ".env.local");
if (!fs.existsSync(envFile)) {
  console.error(`Missing env file: ${path.basename(envFile)}`);
  process.exit(1);
}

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

const rawDbUrl = readEnvVar(envFile, "STUDYLEA_DATABASE_URL");
if (!rawDbUrl) {
  console.error(`STUDYLEA_DATABASE_URL not found in ${path.basename(envFile)}.`);
  process.exit(1);
}

// Strip Prisma-only query parameters (like ?schema=public) that pg_dump rejects
function sanitizePgUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    parsed.searchParams.delete("schema");
    return parsed.toString();
  } catch {
    return urlStr;
  }
}

const dbUrl = sanitizePgUrl(rawDbUrl);

// Check pg_dump availability
const check = spawnSync("pg_dump", ["--version"], { stdio: "pipe", shell: false });
if (check.status !== 0) {
  console.error("pg_dump was not found on your PATH.");
  console.error("Install PostgreSQL client tools (or add PostgreSQL's bin folder to PATH), then re-run this script.");
  process.exit(1);
}

const backupsDir = "D:\\Workspace\\App_Projects\\StudyLea";
fs.mkdirSync(backupsDir, { recursive: true });

const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
const outFile = path.join(backupsDir, `studylea-${target}-${stamp}.dump`);

console.log(`Starting ${target.toUpperCase()} database backup...`);
console.log(`Output file: ${outFile}`);

const result = spawnSync(
  "pg_dump",
  [dbUrl, "-Fc", "--no-owner", "--no-acl", "-f", outFile],
  { stdio: "inherit", shell: false },
);

if (result.error) {
  console.error(`Backup failed: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`pg_dump exited with code ${result.status}.`);
  process.exit(result.status || 1);
}

const sizeBytes = fs.statSync(outFile).size;
const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
console.log(`\nBackup complete! Saved ${sizeMb} MB to:`);
console.log(`  ${outFile}`);
