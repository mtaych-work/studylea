// Shared types and validation for exporting / importing tutor lessons between classrooms and environments.

export const LESSON_EXPORT_FORMAT = "studylea-lessons";
export const LESSON_EXPORT_VERSION = 1;

export type ExportedLessonContent = {
  type: string;
  content: string;
  order: number;
};

export type ExportedLesson = {
  title: string;
  categoryName: string;
  summary: string;
  description: string;
  content: string;
  difficulty: string;
  estimatedMinutes: number;
  isPublished: boolean;
  coverImageUrl: string | null;
  headerPromptDraft: string | null;
  visualPromptDraft: string | null;
  contents: ExportedLessonContent[];
  // Informational only: classrooms are environment specific and are never imported automatically.
  classroomNames: string[];
};

export type LessonExportPayload = {
  format: typeof LESSON_EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  lessonCount: number;
  lessons: ExportedLesson[];
};

const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

function str(value: unknown, max: number, fallback = ""): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

function optStr(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Validates an untrusted export file and returns clean lessons, plus any problems found. */
export function parseLessonExportPayload(raw: unknown): { lessons: ExportedLesson[]; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { lessons: [], errors: ["The file is not a valid StudyLea lesson export."] };
  }
  const payload = raw as Record<string, unknown>;
  if (payload.format !== LESSON_EXPORT_FORMAT) {
    return { lessons: [], errors: ["This file is not a StudyLea lesson export (unexpected format)."] };
  }
  if (typeof payload.version === "number" && payload.version > LESSON_EXPORT_VERSION) {
    return { lessons: [], errors: ["This export was created by a newer StudyLea version and cannot be imported."] };
  }
  if (!Array.isArray(payload.lessons) || payload.lessons.length === 0) {
    return { lessons: [], errors: ["The export file contains no lessons."] };
  }

  const lessons: ExportedLesson[] = [];
  payload.lessons.forEach((item: unknown, index: number) => {
    if (!item || typeof item !== "object") {
      errors.push(`Lesson ${index + 1}: invalid entry.`);
      return;
    }
    const l = item as Record<string, unknown>;
    const title = str(l.title, 200).trim();
    const categoryName = str(l.categoryName, 120).trim();
    if (!title) {
      errors.push(`Lesson ${index + 1}: title is missing.`);
      return;
    }
    if (!categoryName) {
      errors.push(`Lesson "${title}": subject/category is missing.`);
      return;
    }
    const rawContents = Array.isArray(l.contents) ? l.contents : [];
    const contents: ExportedLessonContent[] = rawContents
      .filter((c: unknown): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
      .map((c, i) => ({
        type: str(c.type, 40, "text") || "text",
        content: typeof c.content === "string" ? c.content : "",
        order: typeof c.order === "number" && Number.isFinite(c.order) ? Math.floor(c.order) : i,
      }));
    const content = typeof l.content === "string" ? l.content : "";
    if (contents.length === 0 && !content.trim()) {
      errors.push(`Lesson "${title}": has no content.`);
      return;
    }
    const difficulty = typeof l.difficulty === "string" && DIFFICULTIES.has(l.difficulty.toLowerCase())
      ? l.difficulty.toLowerCase()
      : "beginner";
    lessons.push({
      title,
      categoryName,
      summary: str(l.summary, 1000),
      description: str(l.description, 2000),
      content,
      difficulty,
      estimatedMinutes: typeof l.estimatedMinutes === "number" && l.estimatedMinutes > 0 ? Math.min(600, Math.floor(l.estimatedMinutes)) : 5,
      isPublished: l.isPublished === true,
      coverImageUrl: optStr(l.coverImageUrl),
      headerPromptDraft: optStr(l.headerPromptDraft),
      visualPromptDraft: optStr(l.visualPromptDraft),
      contents,
      classroomNames: Array.isArray(l.classroomNames)
        ? l.classroomNames.filter((n: unknown): n is string => typeof n === "string").slice(0, 50)
        : [],
    });
  });

  return { lessons, errors };
}
