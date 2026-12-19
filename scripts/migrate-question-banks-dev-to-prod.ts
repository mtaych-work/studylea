import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

function readDatabaseUrl(envFileName: string): string {
  const filePath = path.resolve(process.cwd(), envFileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Environment file not found: ${filePath}`);
  }
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const match = lines.find((line) => line.startsWith("STUDYLEA_DATABASE_URL="));
  if (!match) {
    throw new Error(`STUDYLEA_DATABASE_URL not found in ${envFileName}`);
  }
  return match
    .slice("STUDYLEA_DATABASE_URL=".length)
    .trim()
    .replace(/^["']|["']$/g, "");
}

async function main() {
  const devUrl = readDatabaseUrl(".env.local");
  const prodUrl = readDatabaseUrl(".env.production");

  const devPrisma = new PrismaClient({ datasources: { db: { url: devUrl } } });
  const prodPrisma = new PrismaClient({ datasources: { db: { url: prodUrl } } });

  try {
    console.log("Connecting to DEV (.env.local) and PROD (.env.production)...");
    const [devBanks, prodUsers, prodExistingBanks] = await Promise.all([
      devPrisma.questionBank.findMany({
        include: {
          createdBy: { select: { id: true, email: true } },
          questionItems: { orderBy: { sortOrder: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prodPrisma.user.findMany({
        select: { id: true, email: true, role: true },
      }),
      prodPrisma.questionBank.findMany({
        select: { id: true, name: true, moduleCode: true },
      }),
    ]);

    if (prodUsers.length === 0) {
      throw new Error("PROD database has no users. Create at least one admin or tutor user in PROD first.");
    }

    const prodUserById = new Map(prodUsers.map((u) => [u.id, u]));
    const prodUserByEmail = new Map(prodUsers.map((u) => [u.email.toLowerCase(), u]));
    const fallbackOwner =
      prodUsers.find((u) => u.role === "TUTOR") ??
      prodUsers.find((u) => u.role === "ADMIN") ??
      prodUsers[0];

    const prodBankById = new Map(prodExistingBanks.map((b) => [b.id, b]));
    const prodBankByKey = new Map(
      prodExistingBanks.map((b) => [`${b.moduleCode.toLowerCase()}::${b.name.toLowerCase()}`, b]),
    );

    let banksInserted = 0;
    let banksSkipped = 0;
    let questionsInserted = 0;
    let questionsSkipped = 0;

    for (const bank of devBanks) {
      const existingById = prodBankById.get(bank.id);
      const existingByKey = prodBankByKey.get(`${bank.moduleCode.toLowerCase()}::${bank.name.toLowerCase()}`);
      let targetBankId = existingById?.id ?? existingByKey?.id ?? null;

      if (!targetBankId) {
        const mappedOwner =
          prodUserById.get(bank.createdById) ??
          prodUserByEmail.get(bank.createdBy.email.toLowerCase()) ??
          fallbackOwner;

        const created = await prodPrisma.questionBank.create({
          data: {
            id: bank.id,
            name: bank.name,
            moduleCode: bank.moduleCode,
            description: bank.description,
            questions: bank.questions ?? [],
            createdById: mappedOwner.id,
            createdAt: bank.createdAt,
          },
          select: { id: true },
        });
        targetBankId = created.id;
        banksInserted += 1;
        console.log(`+ Inserted QuestionBank: [${bank.moduleCode}] ${bank.name}`);
      } else {
        banksSkipped += 1;
        console.log(`= Existing QuestionBank: [${bank.moduleCode}] ${bank.name}`);
      }

      if (bank.questionItems.length > 0) {
        const result = await prodPrisma.question.createMany({
          data: bank.questionItems.map((q) => ({
            id: q.id,
            questionBankId: targetBankId!,
            type: q.type,
            topic: q.topic,
            isActive: q.isActive,
            status: q.status,
            prompt: q.prompt,
            options: q.options === null ? undefined : q.options,
            correctAnswer: q.correctAnswer,
            correctAnswers: q.correctAnswers === null ? undefined : q.correctAnswers,
            blanks: q.blanks === null ? undefined : q.blanks,
            pairs: q.pairs === null ? undefined : q.pairs,
            expectedAnswer: q.expectedAnswer,
            acceptedKeywords: q.acceptedKeywords === null ? undefined : q.acceptedKeywords,
            code: q.code,
            language: q.language,
            explanation: q.explanation,
            sortOrder: q.sortOrder,
            createdAt: q.createdAt,
          })),
          skipDuplicates: true,
        });

        questionsInserted += result.count;
        questionsSkipped += bank.questionItems.length - result.count;
        console.log(
          `    Questions: ${result.count} inserted, ${bank.questionItems.length - result.count} already existed`,
        );
      }
    }

    console.log("\n=== Migration Summary (DEV -> PROD) ===");
    console.log(`QuestionBanks: ${banksInserted} inserted, ${banksSkipped} existing (${devBanks.length} total in DEV)`);
    console.log(`Questions    : ${questionsInserted} inserted, ${questionsSkipped} skipped`);
  } finally {
    await Promise.all([devPrisma.$disconnect(), prodPrisma.$disconnect()]);
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
