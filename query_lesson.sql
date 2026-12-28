SELECT id, "urlKey", title, slug, description, content, summary, "categoryId", difficulty, "estimatedMinutes", "order", "isPublished", "createdById", "generationJobId", sourceBasis, timesShared, "bookId", "headerSource", "coverImageUrl", "createdAt", "updatedAt" FROM "Lesson" WHERE id = 'cmxso34nv000c4dlhk4tivrf2';

SELECT id, "lessonId", type, content, "order" FROM "LessonContent" WHERE "lessonId" = 'cmxso34nv000c4dlhk4tivrf2' ORDER BY "order";
