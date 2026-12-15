// Change history
// - 2026-12-15: Added sample teacher and student accounts plus a published lesson and quiz.

import bcrypt from "bcryptjs";
import prisma from "../src/lib/prisma";

async function main() {
  const password = await bcrypt.hash("StudyLea123!", 12);
  const teacher = await prisma.user.upsert({
    where: { email: "teacher@studylea.local" },
    update: {},
    create: {
      email: "teacher@studylea.local",
      name: "Demo Teacher",
      password,
      role: "TEACHER",
      termsAcceptedAt: new Date(),
      privacyAcceptedAt: new Date()
    }
  });
  const student = await prisma.user.upsert({
    where: { email: "student@studylea.local" },
    update: {},
    create: {
      email: "student@studylea.local",
      name: "Demo Student",
      password,
      role: "STUDENT",
      termsAcceptedAt: new Date(),
      privacyAcceptedAt: new Date()
    }
  });

  const existing = await prisma.lesson.findFirst({ where: { title: "How Plants Make Food" } });
  if (!existing) {
    const lesson = await prisma.lesson.create({
      data: {
        title: "How Plants Make Food",
        subject: "Science",
        summary: "Explore how plants use sunlight, water, and carbon dioxide to make glucose.",
        content: "Photosynthesis is the process by which green plants use light energy to turn carbon dioxide and water into glucose. Chlorophyll captures sunlight inside chloroplasts. The glucose provides energy and building material for plant growth, while oxygen is released as a by-product.\n\nThe process has a simple overall equation: carbon dioxide plus water, powered by sunlight, produces glucose and oxygen. Light availability, water, carbon dioxide, and temperature can all affect how quickly photosynthesis happens.",
        difficulty: "Beginner",
        isPublished: true,
        createdById: teacher.id
      }
    });
    await prisma.quiz.create({
      data: {
        lessonId: lesson.id,
        title: "Photosynthesis knowledge check",
        questions: [
          { prompt: "What pigment captures sunlight in a plant?", options: ["Chlorophyll", "Glucose", "Oxygen"], answerIndex: 0 },
          { prompt: "Which gas do plants take in for photosynthesis?", options: ["Nitrogen", "Carbon dioxide", "Helium"], answerIndex: 1 },
          { prompt: "What useful sugar is made during photosynthesis?", options: ["Glucose", "Salt", "Protein"], answerIndex: 0 }
        ]
      }
    });
  }

  console.log(`Seeded teacher=${teacher.email}, student=${student.email}`);
  console.log("Demo password: StudyLea123!");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
