import { NextResponse } from "next/server";
import { jsonrepair } from "jsonrepair";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { callTutorLLM, resolveTutorLLMConfig } from "@/lib/tutor-llm";
import { extractTextFromUploadedFile } from "@/lib/material-extractor";

export type GeneratedSlide = {
  id: string;
  title: string;
  bulletPoints: string[];
  speakerNotes?: string;
};

export type GeneratedCodeExample = {
  id: string;
  title: string;
  language: string;
  code: string;
  explanation: string;
};

export type GeneratedShortLesson = {
  title: string;
  summary: string;
  sections: { id: string; heading: string; body: string }[];
};

export type GeneratedFlashCard = {
  id: string;
  front: string;
  back: string;
};

export type GeneratedQuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
};

function makeId(prefix: string, idx: number) {
  return `${prefix}_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1) return null;
  const slice = end > start ? cleaned.slice(start, end + 1) : cleaned.slice(start);
  try {
    const parsed = JSON.parse(slice);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    try {
      const repaired = JSON.parse(jsonrepair(slice));
      return repaired && typeof repaired === "object" && !Array.isArray(repaired)
        ? (repaired as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const contentType = request.headers.get("content-type") || "";
    let topic = "";
    let subject = "";
    let difficulty = "beginner";
    let instructions = "";
    let suppliedMaterials = "";
    let lessonIds: string[] = [];
    let formats: string[] = ["SLIDES", "CODE_EXAMPLES", "SHORT_LESSON"];
    let slideCount = 5;
    let codeExampleCount = 2;
    const extractedFiles: { name: string; text: string }[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      topic = String(form.get("topic") ?? "").trim().slice(0, 150);
      subject = String(form.get("subject") ?? "").trim().slice(0, 100);
      difficulty = String(form.get("difficulty") ?? "beginner").trim().toLowerCase();
      instructions = String(form.get("instructions") ?? "").trim().slice(0, 4000);
      suppliedMaterials = String(form.get("suppliedMaterials") ?? "").trim().slice(0, 15000);
      slideCount = Math.min(15, Math.max(1, Number(form.get("slideCount")) || 5));
      codeExampleCount = Math.min(8, Math.max(1, Number(form.get("codeExampleCount")) || 2));

      try {
        const parsedLessons = JSON.parse(String(form.get("lessonIds") ?? "[]"));
        if (Array.isArray(parsedLessons)) lessonIds = parsedLessons.map((x) => String(x)).filter(Boolean);
      } catch { /* ignore */ }
      try {
        const parsedFormats = JSON.parse(String(form.get("formats") ?? "[]"));
        if (Array.isArray(parsedFormats) && parsedFormats.length > 0) {
          formats = parsedFormats.map((x) => String(x));
        }
      } catch { /* ignore */ }

      const files = form.getAll("files");
      for (const fileEntry of files) {
        if (fileEntry && typeof fileEntry === "object" && "arrayBuffer" in fileEntry) {
          const file = fileEntry as File;
          if (!file.name || file.size === 0) continue;
          const extracted = await extractTextFromUploadedFile(file);
          if (extracted && extracted.text) extractedFiles.push({ name: extracted.name, text: extracted.text });
        }
      }
    } else {
      const body = await request.json();
      topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 150) : "";
      subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 100) : "";
      difficulty = typeof body.difficulty === "string" ? body.difficulty.trim().toLowerCase() : "beginner";
      instructions = typeof body.instructions === "string" ? body.instructions.trim().slice(0, 4000) : "";
      suppliedMaterials = typeof body.suppliedMaterials === "string" ? body.suppliedMaterials.trim().slice(0, 15000) : "";
      slideCount = Math.min(15, Math.max(1, Number(body.slideCount) || 5));
      codeExampleCount = Math.min(8, Math.max(1, Number(body.codeExampleCount) || 2));
      if (Array.isArray(body.lessonIds)) lessonIds = body.lessonIds.map((x: unknown) => String(x)).filter(Boolean);
      if (Array.isArray(body.formats) && body.formats.length > 0) {
        formats = body.formats.map((x: unknown) => String(x));
      }
    }

    if (!topic) {
      return NextResponse.json({ error: "Topic is required." }, { status: 400 });
    }
    if (!["beginner", "intermediate", "advanced"].includes(difficulty)) {
      difficulty = "beginner";
    }
    const effectiveSubject = subject || topic;

    let sourceLessonText = "";
    if (lessonIds.length > 0) {
      const lessons = await prisma.lesson.findMany({
        where: session.user.role === "ADMIN" ? { id: { in: lessonIds } } : { id: { in: lessonIds }, createdById: session.user.id },
        select: { title: true, summary: true, content: true },
      });
      sourceLessonText = lessons
        .map((l) => `### Lesson: ${l.title}\n${l.summary ? `${l.summary}\n` : ""}${l.content}`)
        .join("\n\n")
        .slice(0, 10000);
    }

    const materialSections = [
      suppliedMaterials ? `### Supplied Materials\n${suppliedMaterials}` : "",
      ...extractedFiles.map((f) => `### Attached File: ${f.name}\n${f.text}`),
      sourceLessonText ? `### Existing Source Lessons\n${sourceLessonText}` : "",
    ]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 16000);

    const wantSlides = formats.includes("SLIDES");
    const wantCode = formats.includes("CODE_EXAMPLES");
    const wantShortLesson = formats.includes("SHORT_LESSON");
    const wantFlashCards = formats.includes("FLASH_CARDS");
    const wantQuiz = formats.includes("QUIZ");

    const systemPrompt = [
      "You are an expert curriculum designer for StudyLea. Return ONLY valid JSON with no markdown fences or extra commentary.",
      "Tightly integrate every generated resource with the provided existing lesson content and the tutor's instructions.",
      "Format each section body in clean Markdown: use ## subheadings, **bold** key terms, *italics*, `inline code`, bullet/numbered lists, and Markdown pipe tables (| Col 1 | Col 2 |\\n| --- | --- |\\n| ... | ... |) for comparisons or step-by-step traces.",
      "When generating a shortLesson, structure sections progressively for learners: (1) Background & Theory, (2) How to Apply It (step-by-step recipe / trace table), and (3) Where to Use It & Real-World Applications.",
      "Generate ONLY the requested resource types and leave unselected types empty (null or []).",
    ].join(" ");
    const userPrompt = [
      `Topic: ${topic}`,
      `Subject: ${effectiveSubject}`,
      `Difficulty: ${difficulty}`,
      instructions ? `Tutor Prompt / Instructions: ${instructions}` : "",
      materialSections ? `Reference Materials:\n${materialSections}` : "",
      "Generate lesson materials in this exact JSON shape:",
      "{",
      wantShortLesson
        ? '  "shortLesson": { "title": "string", "summary": "1-2 sentence summary", "sections": [ /* 3-4 well-structured Markdown sections covering Theory/Background, How to Apply (with table/steps), and Where to Use/Real-World Applications */ { "heading": "string", "body": "detailed Markdown teaching section using ## headings, lists, `inline code`, and Markdown tables where helpful" }] },'
        : '  "shortLesson": null,',
      wantSlides
        ? '  "slides": [ /* appropriate number of concise slides (typically 4-6) */ { "title": "string", "bulletPoints": ["point 1", "point 2", "point 3"], "speakerNotes": "string" } ],'
        : '  "slides": [],',
      wantCode
        ? '  "codeExamples": [ /* practical commented examples (typically 1-3) */ { "title": "string", "language": "javascript", "code": "string", "explanation": "detailed Markdown explanation including time/space complexity" } ],'
        : '  "codeExamples": [],',
      wantFlashCards
        ? '  "flashCards": [ /* 4-6 concise Q&A cards (interleaved as checkpoints between lesson sections) */ { "front": "question or term", "back": "clear concise answer" } ],'
        : '  "flashCards": [],',
      wantQuiz
        ? '  "quizQuestions": [ /* 4-5 multiple-choice quick-check questions */ { "prompt": "string", "options": ["A", "B", "C", "D"], "correctAnswer": 0, "explanation": "why this answer is correct" } ]'
        : '  "quizQuestions": []',
      "}",
    ]
      .filter(Boolean)
      .join("\n\n");

    // Hard block when the tutor has neither a private LLM nor an Admin-shared System LLM.
    try {
      await resolveTutorLLMConfig(session.user.id, session.user.role, "text");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No LLM is configured for your account." },
        { status: 403 },
      );
    }

    let usedLLM = false;
    let warning: string | undefined;
    let slides: GeneratedSlide[] = [];
    let codeExamples: GeneratedCodeExample[] = [];
    let shortLesson: GeneratedShortLesson | null = null;
    let flashCards: GeneratedFlashCard[] = [];
    let quizQuestions: GeneratedQuizQuestion[] = [];

    try {
      const llmReply = await callTutorLLM(
        session.user.id,
        session.user.role,
        systemPrompt,
        userPrompt,
        5000,
      );
      const parsed = extractJsonObject(llmReply);
      if (parsed) {
        usedLLM = true;
        if (wantSlides && Array.isArray(parsed.slides)) {
          slides = parsed.slides
            .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
            .map((s, idx) => ({
              id: makeId("slide", idx),
              title: typeof s.title === "string" && s.title.trim() ? s.title.trim() : `Slide ${idx + 1}: ${topic}`,
              bulletPoints: Array.isArray(s.bulletPoints)
                ? s.bulletPoints.map((b) => String(b).trim()).filter(Boolean)
                : [],
              speakerNotes: typeof s.speakerNotes === "string" ? s.speakerNotes.trim() : "",
            }))
            .filter((s) => s.bulletPoints.length > 0 || s.speakerNotes);
        }

        if (wantCode && Array.isArray(parsed.codeExamples)) {
          codeExamples = parsed.codeExamples
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
            .map((c, idx) => ({
              id: makeId("code", idx),
              title: typeof c.title === "string" && c.title.trim() ? c.title.trim() : `Example ${idx + 1}`,
              language: typeof c.language === "string" && c.language.trim() ? c.language.trim() : "javascript",
              code: typeof c.code === "string" ? c.code.trim() : "",
              explanation: typeof c.explanation === "string" ? c.explanation.trim() : "",
            }))
            .filter((c) => c.code.length > 0);
        }

        if (wantShortLesson && parsed.shortLesson && typeof parsed.shortLesson === "object") {
          const sl = parsed.shortLesson as Record<string, unknown>;
          const sections = Array.isArray(sl.sections)
            ? sl.sections
                .filter((sec): sec is Record<string, unknown> => Boolean(sec && typeof sec === "object"))
                .map((sec, idx) => ({
                  id: makeId("sec", idx),
                  heading: typeof sec.heading === "string" && sec.heading.trim() ? sec.heading.trim() : `Section ${idx + 1}`,
                  body: typeof sec.body === "string" ? sec.body.trim() : "",
                }))
                .filter((sec) => sec.body.length > 0)
            : [];
          if (sections.length > 0 || (typeof sl.summary === "string" && sl.summary.trim())) {
            shortLesson = {
              title: typeof sl.title === "string" && sl.title.trim() ? sl.title.trim() : topic,
              summary: typeof sl.summary === "string" ? sl.summary.trim() : `Short lesson on ${topic}.`,
              sections,
            };
          }
        }

        if (wantFlashCards && Array.isArray(parsed.flashCards)) {
          flashCards = parsed.flashCards
            .filter((fc): fc is Record<string, unknown> => Boolean(fc && typeof fc === "object"))
            .map((fc, idx) => ({
              id: makeId("fc", idx),
              front: typeof fc.front === "string" ? fc.front.trim() : "",
              back: typeof fc.back === "string" ? fc.back.trim() : "",
            }))
            .filter((fc) => fc.front.length > 0 && fc.back.length > 0);
        }

        if (wantQuiz && Array.isArray(parsed.quizQuestions)) {
          quizQuestions = parsed.quizQuestions
            .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === "object"))
            .map((q, idx) => {
              const options = Array.isArray(q.options)
                ? q.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6)
                : [];
              const rawCorrect = Number(q.correctAnswer);
              const correctAnswer =
                Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < options.length
                  ? rawCorrect
                  : 0;
              return {
                id: makeId("quiz", idx),
                prompt: typeof q.prompt === "string" ? q.prompt.trim() : "",
                options,
                correctAnswer,
                explanation: typeof q.explanation === "string" ? q.explanation.trim() : "",
              };
            })
            .filter((q) => q.prompt.length > 0 && q.options.length >= 2);
        }
      } else {
        warning = "AI returned an unparseable response; created editable template draft.";
      }
    } catch (err) {
      warning = err instanceof Error ? err.message : "LLM unavailable; created editable template draft.";
    }

    // Fallback if LLM was unavailable or returned empty sections
    if (wantShortLesson && !shortLesson) {
      shortLesson = {
        title: `${topic}`,
        summary: `A ${difficulty} short lesson covering ${topic}.`,
        sections: [
          {
            id: makeId("sec", 0),
            heading: `Introduction to ${topic}`,
            body: instructions || `Key concepts and intuition for ${topic}.`,
          },
          {
            id: makeId("sec", 1),
            heading: "Core Concepts & Practice",
            body: suppliedMaterials
              ? suppliedMaterials.slice(0, 600)
              : `Review the core rules, trade-offs, and practical applications of ${topic}.`,
          },
        ],
      };
    }

    if (wantSlides && slides.length === 0) {
      slides = Array.from({ length: Math.min(slideCount, 3) }, (_, idx) => ({
        id: makeId("slide", idx),
        title: idx === 0 ? `${topic}: Overview` : idx === 1 ? `${topic}: Key Mechanics` : `${topic}: Summary`,
        bulletPoints: [
          `Core idea ${idx + 1} for ${topic}`,
          `Important detail for ${difficulty} learners`,
        ],
        speakerNotes: `Explain slide ${idx + 1} clearly with a concrete example.`,
      }));
    }

    if (wantCode && codeExamples.length === 0) {
      codeExamples = [
        {
          id: makeId("code", 0),
          title: `${topic} Example`,
          language: "javascript",
          code: `// Example demonstrating ${topic}\nfunction example(input) {\n  return input;\n}`,
          explanation: `Walks through a basic ${topic} implementation.`,
        },
      ];
    }

    return NextResponse.json({
      generated: {
        topic,
        subject: effectiveSubject,
        difficulty,
        shortLesson,
        slides,
        codeExamples,
        flashCards,
        quizQuestions,
      },
      usedLLM,
      warning,
    });
  } catch (error) {
    console.error("Generate tutor lesson error:", error);
    return NextResponse.json({ error: "Could not generate lesson materials." }, { status: 500 });
  }
}
