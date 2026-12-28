import type { LessonSlideItem } from "@/lib/pptx-export";

export type LessonPanelType = "markdown" | "richtext" | "html" | "attachment" | "url";

export type LessonMarkdownTemplateId = "table" | "flashcards" | "quiz";

export type LessonMarkdownTemplateResult = {
  caption: string;
  content: string;
};

export const MARKDOWN_TABLE_TEMPLATE = [
  "| Column 1 | Column 2 | Column 3 |",
  "| --- | --- | --- |",
  "| Row 1 Col 1 | Row 1 Col 2 | Row 1 Col 3 |",
  "| Row 2 Col 1 | Row 2 Col 2 | Row 2 Col 3 |",
].join("\n");

export function buildFlashCardBlock(number: number): string {
  return `**Card ${number}:** Write your question or term here.\n\n- **Answer:** Write the answer or definition here.`;
}

export function buildQuizQuestionBlock(number: number): string {
  return [
    `**Q${number}. Write your question here?**`,
    "",
    "- Option A",
    "- **Option B (Correct)**",
    "- Option C",
    "- Option D",
    "",
    "*Explanation:* Explain why Option B is correct.",
  ].join("\n");
}

function nextSequentialNumber(content: string, regex: RegExp): number {
  let max = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const num = Number.parseInt(match[1], 10);
    if (Number.isFinite(num) && num > max) max = num;
  }
  return max + 1;
}

/**
 * Generates or appends Markdown template content (table, flash cards, or quick quiz)
 * matching the exact formats parsed by LessonRichText and InteractiveLessonWidgets.
 */
export function applyMarkdownPanelTemplate(
  panel: Pick<LessonPanel, "caption" | "content">,
  templateId: LessonMarkdownTemplateId,
): LessonMarkdownTemplateResult {
  const existingCaption = panel.caption.trim();
  const existingContent = panel.content.trim();

  if (templateId === "table") {
    return {
      caption: panel.caption,
      content: existingContent
        ? `${existingContent}\n\n${MARKDOWN_TABLE_TEMPLATE}\n`
        : `${MARKDOWN_TABLE_TEMPLATE}\n`,
    };
  }

  if (templateId === "flashcards") {
    const caption = /flash\s*cards?/i.test(existingCaption)
      ? panel.caption
      : existingCaption
        ? `${existingCaption} — Flash Cards`
        : "Flash Cards";

    if (!existingContent) {
      return {
        caption,
        content: [buildFlashCardBlock(1), buildFlashCardBlock(2)].join("\n\n---\n\n"),
      };
    }

    const nextNum = nextSequentialNumber(existingContent, /\*\*Card\s*(\d+):?\*\*/gi);
    return {
      caption,
      content: `${existingContent}\n\n---\n\n${buildFlashCardBlock(nextNum)}`,
    };
  }

  // templateId === "quiz"
  const caption = /quiz/i.test(existingCaption)
    ? panel.caption
    : existingCaption
      ? `${existingCaption} — Quick Quiz`
      : "Quick Quiz";

  if (!existingContent) {
    return {
      caption,
      content: [buildQuizQuestionBlock(1), buildQuizQuestionBlock(2)].join("\n\n---\n\n"),
    };
  }

  const nextNum = nextSequentialNumber(existingContent, /\*\*Q(\d+)\./gi);
  return {
    caption,
    content: `${existingContent}\n\n---\n\n${buildQuizQuestionBlock(nextNum)}`,
  };
}

export type LessonAttachmentKind = "image" | "pdf" | "word" | "powerpoint" | "html" | "other";

export type LessonPanelAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: LessonAttachmentKind;
  dataUrl: string;
  extractedText?: string;
  slides?: LessonSlideItem[];
  allowDownload?: boolean;
};

export type LessonPanel = {
  id: string;
  panelType: LessonPanelType;
  caption: string;
  content: string;
  attachment?: LessonPanelAttachment;
};

export function detectAttachmentKind(fileName: string, mimeType: string): LessonAttachmentKind {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(lower)) return "image";
  if (mime === "application/pdf" || lower.endsWith(".pdf")) return "pdf";
  if (/\.(html?|xhtml)$/i.test(lower) || mime === "text/html") return "html";
  if (/\.(pptx?|ppsx?|potx?|odp)$/i.test(lower) || mime.includes("presentation") || mime.includes("powerpoint")) return "powerpoint";
  if (/\.(docx?|odt|rtf)$/i.test(lower) || mime.includes("wordprocessingml") || mime.includes("msword")) return "word";
  return "other";
}

export function parseLessonPanel(raw: string, fallbackId = ""): LessonPanel | null {
  try {
    const parsed = JSON.parse(raw) as Partial<LessonPanel>;
    if (!parsed || typeof parsed !== "object") return null;
    const panelType: LessonPanelType =
      parsed.panelType === "markdown" ||
      parsed.panelType === "html" ||
      parsed.panelType === "attachment" ||
      parsed.panelType === "url" ||
      parsed.panelType === "richtext"
        ? parsed.panelType
        : "richtext";
    return {
      id: typeof parsed.id === "string" && parsed.id ? parsed.id : fallbackId || crypto.randomUUID(),
      panelType,
      caption: typeof parsed.caption === "string" ? parsed.caption : "",
      content: typeof parsed.content === "string" ? parsed.content : "",
      attachment: parsed.attachment && typeof parsed.attachment === "object"
        ? {
            fileName: String(parsed.attachment.fileName ?? "attachment"),
            mimeType: String(parsed.attachment.mimeType ?? "application/octet-stream"),
            sizeBytes: Number(parsed.attachment.sizeBytes ?? 0),
            kind: parsed.attachment.kind ?? detectAttachmentKind(String(parsed.attachment.fileName ?? ""), String(parsed.attachment.mimeType ?? "")),
            dataUrl: String(parsed.attachment.dataUrl ?? ""),
            extractedText: typeof parsed.attachment.extractedText === "string" ? parsed.attachment.extractedText : undefined,
            slides: Array.isArray(parsed.attachment.slides) ? parsed.attachment.slides : undefined,
            ...(parsed.attachment.allowDownload === false ? { allowDownload: false } : {}),
          }
        : undefined,
    };
  } catch {
    return null;
  }
}

export function serializeLessonPanel(panel: LessonPanel): string {
  return JSON.stringify({
    id: panel.id,
    panelType: panel.panelType,
    caption: panel.caption.trim(),
    content: panel.content,
    ...(panel.attachment ? { attachment: panel.attachment } : {}),
  });
}

export function buildPanelsFromLessonContents(
  contents: Array<{ id?: string; type: string; content: string }>,
  fallbackContent: string,
): LessonPanel[] {
  const panels: LessonPanel[] = [];
  contents.forEach((row, idx) => {
    if (row.type === "panel") {
      const parsed = parseLessonPanel(row.content, row.id || `panel-${idx}`);
      if (parsed) panels.push(parsed);
    } else if (row.type === "text" && row.content.trim()) {
      panels.push({
        id: row.id || `text-${idx}`,
        panelType: "richtext",
        caption: "",
        content: row.content,
      });
    }
  });

  if (panels.length === 0 && fallbackContent.trim()) {
    panels.push({
      id: "panel-initial",
      panelType: "richtext",
      caption: "",
      content: fallbackContent,
    });
  }

  return panels;
}

export function buildPlainLessonContentFromPanels(panels: LessonPanel[], fallbackTitle: string): string {
  const parts: string[] = [];
  for (const panel of panels) {
    if ((panel.panelType === "richtext" || panel.panelType === "markdown") && panel.content.trim()) {
      parts.push(panel.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    } else if (panel.panelType === "attachment" && panel.attachment) {
      const label = panel.caption.trim() || panel.attachment.fileName;
      if (panel.attachment.extractedText?.trim()) {
        parts.push(`[Attachment: ${label}]\n${panel.attachment.extractedText.trim().slice(0, 1500)}`);
      } else {
        parts.push(`[Attachment: ${label}]`);
      }
    } else if (panel.panelType === "html" && panel.caption.trim()) {
      parts.push(`[Interactive HTML: ${panel.caption.trim()}]`);
    } else if (panel.panelType === "url" && panel.content.trim()) {
      parts.push(`[URL: ${panel.caption.trim() || panel.content.trim()}] ${panel.content.trim()}`);
    }
  }
  return parts.join("\n\n").trim() || fallbackTitle.trim() || "Lesson content";
}

export type GeneratedLessonAssemblyInput = {
  topic: string;
  shortLesson?: {
    title?: string;
    summary?: string;
    sections: Array<{ heading: string; body: string }>;
  } | null;
  codeExamples?: Array<{ title?: string; language?: string; code: string; explanation?: string }>;
  flashCards?: Array<{ front: string; back: string }>;
  quizQuestions?: Array<{ prompt: string; options: string[]; correctAnswer: number; explanation?: string }>;
  hasSlides?: boolean;
};

function formatFlashCardsMarkdown(cards: Array<{ front: string; back: string }>): string {
  return cards
    .map((fc, idx) => `**Card ${idx + 1}:** ${fc.front}\n\n- **Answer:** ${fc.back}`)
    .join("\n\n---\n\n");
}

function formatQuickQuizMarkdown(
  questions: Array<{ prompt: string; options: string[]; correctAnswer: number; explanation?: string }>,
): string {
  return questions
    .map((q, idx) => {
      const opts = q.options
        .map((o, i) => `- ${i === q.correctAnswer ? `**${o} (Correct)**` : o}`)
        .join("\n");
      return `**Q${idx + 1}. ${q.prompt}**\n\n${opts}${q.explanation ? `\n\n*Explanation:* ${q.explanation}` : ""}`;
    })
    .join("\n\n---\n\n");
}

/**
 * Assembles AI-generated lesson sections, code examples, flash cards, and quick quizzes
 * into Markdown panels, interleaving interactive Flash Cards and Quick Quizzes between sections.
 */
export function buildLessonPanelsFromGenerated(input: GeneratedLessonAssemblyInput): LessonPanel[] {
  const stamp = Date.now();
  const sectionPanels: LessonPanel[] = (input.shortLesson?.sections ?? [])
    .filter((sec) => sec.body.trim().length > 0)
    .map((sec, idx) => ({
      id: `gen-sec-${stamp}-${idx}`,
      panelType: "markdown",
      caption: sec.heading.trim(),
      content: sec.body.trim(),
    }));

  const codePanels: LessonPanel[] = [];
  (input.codeExamples ?? []).forEach((ex, idx) => {
    const parts: string[] = [];
    if (ex.code.trim()) {
      parts.push(`\`\`\`${ex.language || "javascript"}\n${ex.code.trim()}\n\`\`\``);
    }
    if (ex.explanation?.trim()) {
      parts.push(ex.explanation.trim());
    }
    if (parts.length > 0) {
      codePanels.push({
        id: `gen-code-${stamp}-${idx}`,
        panelType: "markdown",
        caption: ex.title?.trim() || `Code Example ${idx + 1}`,
        content: parts.join("\n\n"),
      });
    }
  });

  const fc = input.flashCards ?? [];
  const fcSplit = fc.length >= 4 ? Math.ceil(fc.length / 2) : fc.length;
  const fcFirst = fc.slice(0, fcSplit);
  const fcSecond = fc.slice(fcSplit);

  const qq = input.quizQuestions ?? [];
  const qqSplit = qq.length >= 4 ? Math.ceil(qq.length / 2) : 0;
  const qqFirst = qqSplit > 0 ? qq.slice(0, qqSplit) : [];
  const qqSecond = qqSplit > 0 ? qq.slice(qqSplit) : qq;

  const panels: LessonPanel[] = [];

  if (sectionPanels.length > 0) {
    // 1. Opening Theory / Background section
    panels.push(sectionPanels[0]);

    // 2. First Flash Cards checkpoint right after Theory
    if (fcFirst.length > 0) {
      panels.push({
        id: `gen-fc-${stamp}-1`,
        panelType: "markdown",
        caption: `Flash Cards — Core Concepts (${fcFirst.length})`,
        content: formatFlashCardsMarkdown(fcFirst),
      });
    }

    // 3. Remaining teaching sections (How to Apply, etc.)
    for (let i = 1; i < sectionPanels.length; i++) {
      panels.push(sectionPanels[i]);
      // Place first Quick Quiz checkpoint after the 2nd section when split
      if (i === 1 && qqFirst.length > 0) {
        panels.push({
          id: `gen-quiz-${stamp}-1`,
          panelType: "markdown",
          caption: `Quick Quiz — Checkpoint (${qqFirst.length})`,
          content: formatQuickQuizMarkdown(qqFirst),
        });
      }
    }
  } else if (fcFirst.length > 0) {
    panels.push({
      id: `gen-fc-${stamp}-1`,
      panelType: "markdown",
      caption: `Flash Cards (${fcFirst.length})`,
      content: formatFlashCardsMarkdown(fcFirst),
    });
  }

  // 4. Code example panels
  panels.push(...codePanels);

  // 5. Second Flash Cards checkpoint after Code Examples
  if (fcSecond.length > 0) {
    panels.push({
      id: `gen-fc-${stamp}-2`,
      panelType: "markdown",
      caption: `Flash Cards — Implementation & Practice (${fcSecond.length})`,
      content: formatFlashCardsMarkdown(fcSecond),
    });
  }

  // 6. Final Quick Quiz checkpoint
  if (qqSecond.length > 0) {
    panels.push({
      id: `gen-quiz-${stamp}-2`,
      panelType: "markdown",
      caption: `Quick Quiz (${qqSecond.length})`,
      content: formatQuickQuizMarkdown(qqSecond),
    });
  } else if (sectionPanels.length <= 1 && qqFirst.length > 0) {
    panels.push({
      id: `gen-quiz-${stamp}-1`,
      panelType: "markdown",
      caption: `Quick Quiz (${qqFirst.length})`,
      content: formatQuickQuizMarkdown(qqFirst),
    });
  }

  if (panels.length === 0 && input.hasSlides) {
    panels.push({
      id: `gen-slides-intro-${stamp}`,
      panelType: "markdown",
      caption: "Overview",
      content: `Presentation slides for ${input.topic.trim() || "this lesson"}.`,
    });
  }

  return panels;
}
