import type { LessonSlideItem } from "@/lib/pptx-export";

export type LessonPanelType = "markdown" | "richtext" | "html" | "attachment" | "url";

export type LessonAttachmentKind = "image" | "pdf" | "word" | "powerpoint" | "html" | "other";

export type LessonPanelAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: LessonAttachmentKind;
  dataUrl: string;
  extractedText?: string;
  slides?: LessonSlideItem[];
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
