import { NextResponse } from "next/server";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { extractPptxSlidesFromBuffer, extractTextFromUploadedFile } from "@/lib/material-extractor";
import { detectAttachmentKind } from "@/lib/lesson-panels";
import type { LessonSlideItem } from "@/lib/pptx-export";

const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB

function inferMimeType(fileName: string, rawType: string): string {
  if (rawType && rawType !== "application/octet-stream") return rawType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pptx")) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (lower.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return rawType || "application/octet-stream";
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please select a non-empty file." }, { status: 400 });
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return NextResponse.json({ error: "Attachment must be 25 MB or smaller." }, { status: 400 });
    }

    const fileName = file.name || "attachment";
    const mimeType = inferMimeType(fileName, file.type || "");
    const kind = detectAttachmentKind(fileName, mimeType);
    const buffer = Buffer.from(await file.arrayBuffer());
    const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;

    let extractedText = "";
    let slides: LessonSlideItem[] = [];
    if (kind === "html" || kind === "word" || kind === "powerpoint" || kind === "pdf") {
      try {
        const extracted = await extractTextFromUploadedFile(file);
        extractedText = extracted.text;
      } catch {
        extractedText = "";
      }
      if (kind === "powerpoint" && /\.(pptx|ppsx|potx)$/i.test(fileName)) {
        try {
          slides = extractPptxSlidesFromBuffer(buffer);
        } catch {
          slides = [];
        }
      }
    }

    return NextResponse.json({
      attachment: {
        fileName,
        mimeType,
        sizeBytes: file.size,
        kind,
        dataUrl,
        ...(extractedText ? { extractedText } : {}),
        ...(slides.length > 0 ? { slides } : {}),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not process attachment.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
