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
  
  // Add admin user
  const admin = await prisma.user.upsert({
    where: { email: "admin@studylea.local" },
    update: {},
    create: {
      email: "admin@studylea.local",
      name: "Admin User",
      password,
      role: "ADMIN",
      termsAcceptedAt: new Date(),
      privacyAcceptedAt: new Date()
    }
  });

  const lessonCategory = await prisma.category.findFirst({ where: { name: "Science" } })
    ?? await prisma.category.create({ data: { name: "Science", description: "Science lessons and experiments." } });

  const existing = await prisma.lesson.findFirst({ where: { title: "How Plants Make Food" } });
  if (!existing) {
    await prisma.lesson.create({
      data: {
        title: "How Plants Make Food",
        slug: "how-plants-make-food",
        categoryId: lessonCategory.id,
        summary: "Explore how plants use sunlight, water, and carbon dioxide to make glucose.",
        content: "Photosynthesis is the process by which green plants use light energy to turn carbon dioxide and water into glucose. Chlorophyll captures sunlight inside chloroplasts. The glucose provides energy and building material for plant growth, while oxygen is released as a by-product.\n\nThe process has a simple overall equation: carbon dioxide plus water, powered by sunlight, produces glucose and oxygen. Light availability, water, carbon dioxide, and temperature can all affect how quickly photosynthesis happens.",
        difficulty: "beginner",
        isPublished: true,
        createdById: teacher.id
      }
    });
  }

  console.log(`Seeded teacher=${teacher.email}, student=${student.email}, admin=${admin.email}`);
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
