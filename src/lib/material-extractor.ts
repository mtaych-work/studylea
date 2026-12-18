import zlib from "zlib";
import type { LessonSlideItem, PptxVisualElement, PptxVisualSlide } from "@/lib/pptx-export";

type ZipEntry = { name: string; data: Buffer };

/** Minimal ZIP reader using Central Directory (with local-header fallback) for .docx, .pptx, and .xlsx files. */
function readZipEntries(buffer: Buffer, filterFn: (name: string) => boolean): ZipEntry[] {
  const entries: ZipEntry[] = [];

  // Try Central Directory first so ZIPs with Data Descriptors (compressedSize=0 in local header) work reliably.
  const eocdSig = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const eocdOffset = buffer.lastIndexOf(eocdSig);
  if (eocdOffset !== -1 && eocdOffset + 22 <= buffer.length) {
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    if (cdOffset + cdSize <= buffer.length) {
      let pos = cdOffset;
      const cdEnd = cdOffset + cdSize;
      while (pos + 46 <= cdEnd) {
        if (buffer.readUInt32LE(pos) !== 0x02014b50) break;
        const compression = buffer.readUInt16LE(pos + 10);
        const compressedSize = buffer.readUInt32LE(pos + 20);
        const fileNameLength = buffer.readUInt16LE(pos + 28);
        const extraLength = buffer.readUInt16LE(pos + 30);
        const commentLength = buffer.readUInt16LE(pos + 32);
        const localHeaderOffset = buffer.readUInt32LE(pos + 42);
        const name = buffer.toString("utf8", pos + 46, pos + 46 + fileNameLength);
        pos += 46 + fileNameLength + extraLength + commentLength;

        if (!filterFn(name) || localHeaderOffset + 30 > buffer.length) continue;
        if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
        const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        if (compressedSize === 0xffffffff || dataStart + compressedSize > buffer.length) continue;

        const raw = buffer.subarray(dataStart, dataStart + compressedSize);
        try {
          const data = compression === 8 ? zlib.inflateRawSync(raw) : compression === 0 ? raw : Buffer.alloc(0);
          if (data.length > 0) entries.push({ name, data });
        } catch {
          // Ignore corrupted or unsupported compressed entry
        }
      }
      if (entries.length > 0) return entries;
    }
  }

  let offset = 0;
  // Local file header signature: PK\x03\x04 (0x04034b50)
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      const nextSig = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), offset + 1);
      if (nextSig === -1) break;
      offset = nextSig;
      continue;
    }

    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLength + extraLength;
    const name = buffer.toString("utf8", nameStart, nameStart + fileNameLength);

    if (compressedSize === 0xffffffff || dataStart + compressedSize > buffer.length) {
      offset = dataStart;
      continue;
    }

    if (filterFn(name)) {
      const raw = buffer.subarray(dataStart, dataStart + compressedSize);
      try {
        const data = compression === 8 ? zlib.inflateRawSync(raw) : compression === 0 ? raw : Buffer.alloc(0);
        if (data.length > 0) entries.push({ name, data });
      } catch {
        // Ignore corrupted or unsupported compressed entry
      }
    }

    offset = dataStart + compressedSize;
  }
  return entries;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripXmlToText(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<\/(w:p|a:p|p|row|tr|div|li)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s*\n+/g, "\n")
      .trim(),
  );
}

function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(raw)) !== null) {
    const streamBytes = Buffer.from(match[1], "latin1");
    let textStream = "";
    try {
      textStream = zlib.inflateSync(streamBytes).toString("latin1");
    } catch {
      textStream = match[1];
    }

    const tjMatches = textStream.match(/\((?:\\.|[^\\()])*\)\s*Tj|\[(?:[^\]]*)\]\s*TJ/g);
    if (!tjMatches) continue;

    for (const op of tjMatches) {
      const innerStrings = op.match(/\((?:\\.|[^\\()])*\)/g);
      if (!innerStrings) continue;
      const line = innerStrings
        .map((s) =>
          s
            .slice(1, -1)
            .replace(/\\n/g, "\n")
            .replace(/\\r/g, " ")
            .replace(/\\t/g, " ")
            .replace(/\\\(/g, "(")
            .replace(/\\\)/g, ")")
            .replace(/\\\\/g, "\\"),
        )
        .join("");
      if (line.trim()) chunks.push(line.trim());
    }
  }

  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

export async function extractTextFromUploadedFile(file: File): Promise<{ name: string; text: string }> {
  const name = file.name || "attachment";
  const lower = name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (/\.(txt|md|csv|tsv|json|xml|html|js|ts|tsx|jsx|py|java|c|cpp|sql|yml|yaml)$/i.test(lower)) {
    return { name, text: buffer.toString("utf8").slice(0, 12000).trim() };
  }

  if (lower.endsWith(".docx")) {
    const entries = readZipEntries(buffer, (entry) => entry === "word/document.xml");
    const text = entries.map((e) => stripXmlToText(e.data.toString("utf8"))).join("\n").slice(0, 12000).trim();
    return { name, text };
  }

  if (lower.endsWith(".pptx")) {
    const entries = readZipEntries(buffer, (entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const text = entries
      .map((e, idx) => `Slide ${idx + 1}: ${stripXmlToText(e.data.toString("utf8"))}`)
      .join("\n")
      .slice(0, 12000)
      .trim();
    return { name, text };
  }

  if (lower.endsWith(".xlsx")) {
    const entries = readZipEntries(
      buffer,
      (entry) => entry === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/i.test(entry),
    );
    const sharedStringsEntry = entries.find((e) => e.name === "xl/sharedStrings.xml");
    const sharedStrings: string[] = [];
    if (sharedStringsEntry) {
      const xml = sharedStringsEntry.data.toString("utf8");
      const matches = xml.match(/<si>[\s\S]*?<\/si>/g) ?? [];
      for (const m of matches) sharedStrings.push(stripXmlToText(m));
    }

    const sheetText = entries
      .filter((e) => e.name !== "xl/sharedStrings.xml")
      .map((e) => stripXmlToText(e.data.toString("utf8")))
      .join("\n");

    const combined = [sharedStrings.join(" | "), sheetText].filter(Boolean).join("\n").slice(0, 12000).trim();
    return { name, text: combined };
  }

  if (lower.endsWith(".pdf")) {
    const text = extractPdfText(buffer).slice(0, 12000).trim();
    return { name, text };
  }

  return { name, text: "" };
}

function extractParagraphsFromXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
  for (const p of pMatches) {
    const tMatches = p.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const line = decodeXmlEntities(
      tMatches.map((t) => t.replace(/<[^>]+>/g, "")).join(""),
    )
      .replace(/\s+/g, " ")
      .trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
}

function mediaMimeFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/png";
}

function parseSrgbColor(xmlChunk: string): string | undefined {
  const match = xmlChunk.match(/<a:srgbClr\b[^>]*val="([0-9A-Fa-f]{6})"/);
  return match ? `#${match[1]}` : undefined;
}

function parseXfrmBox(xmlChunk: string, slideW: number, slideH: number): { xPct: number; yPct: number; wPct: number; hPct: number } | null {
  const offMatch = xmlChunk.match(/<a:off\b[^>]*x="(-?\d+)"[^>]*y="(-?\d+)"/);
  const extMatch = xmlChunk.match(/<a:ext\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  if (!offMatch || !extMatch) return null;
  const x = Number(offMatch[1]);
  const y = Number(offMatch[2]);
  const cx = Number(extMatch[1]);
  const cy = Number(extMatch[2]);
  if (cx <= 0 || cy <= 0 || slideW <= 0 || slideH <= 0) return null;
  return {
    xPct: (x / slideW) * 100,
    yPct: (y / slideH) * 100,
    wPct: (cx / slideW) * 100,
    hPct: (cy / slideH) * 100,
  };
}

function extractVisualSlide(
  xml: string,
  slideW: number,
  slideH: number,
  relMap: Map<string, string>,
  mediaByPath: Map<string, string>,
): PptxVisualSlide {
  const bgSection = xml.match(/<p:bg\b[\s\S]*?<\/p:bg>/)?.[0] ?? "";
  const backgroundColor = parseSrgbColor(bgSection) ?? "#FFFFFF";
  const elements: PptxVisualElement[] = [];

  // Parse shapes & pictures in document order
  const tokenRegex = /(<p:sp\b[\s\S]*?<\/p:sp>|<p:pic\b[\s\S]*?<\/p:pic>)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(xml)) !== null) {
    const block = match[1];
    const box = parseXfrmBox(block, slideW, slideH);
    if (!box) continue;

    if (block.startsWith("<p:pic")) {
      const embedMatch = block.match(/r:embed="(rId[^"]+)"/);
      if (!embedMatch) continue;
      const target = relMap.get(embedMatch[1]);
      if (!target) continue;
      const dataUrl = mediaByPath.get(target);
      if (!dataUrl) continue;
      elements.push({ kind: "image", ...box, dataUrl });
      continue;
    }

    const spPr = block.match(/<p:spPr\b[\s\S]*?<\/p:spPr>/)?.[0] ?? "";
    const fillSection = spPr.match(/<a:solidFill\b[\s\S]*?<\/a:solidFill>/)?.[0] ?? "";
    const fillColor = parseSrgbColor(fillSection);

    const paragraphs: Array<{
      text: string;
      bold?: boolean;
      fontSizePt?: number;
      color?: string;
      align?: "left" | "center" | "right";
    }> = [];

    const pMatches = block.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
    for (const p of pMatches) {
      const tMatches = p.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
      const text = decodeXmlEntities(tMatches.map((t) => t.replace(/<[^>]+>/g, "")).join(""))
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;

      const algnMatch = p.match(/<a:pPr\b[^>]*algn="(ctr|r|l)"/);
      const align = algnMatch?.[1] === "ctr" ? "center" : algnMatch?.[1] === "r" ? "right" : "left";
      const rPr = p.match(/<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>|<a:rPr\b[^>]*\/>/)?.[0] ?? "";
      const szMatch = rPr.match(/\bsz="(\d+)"/);
      const fontSizePt = szMatch ? Math.round(Number(szMatch[1]) / 100) : undefined;
      const bold = /\bb="1"/.test(rPr) || /<p:ph\b[^>]*type="(?:title|ctrTitle)"/i.test(block);
      const color = parseSrgbColor(rPr);
      paragraphs.push({ text, bold, fontSizePt, color, align });
    }

    if (fillColor || paragraphs.length > 0) {
      elements.push({ kind: "shape", ...box, fillColor, paragraphs });
    }
  }

  return {
    aspectRatio: slideW / slideH,
    backgroundColor,
    elements,
  };
}

export function extractPptxSlidesFromBuffer(buffer: Buffer): LessonSlideItem[] {
  const slideEntries = readZipEntries(buffer, (entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (slideEntries.length === 0) return [];

  // Slide size from ppt/presentation.xml (default 16:9 in EMUs)
  let slideW = 9144000;
  let slideH = 5143500;
  const presEntry = readZipEntries(buffer, (entry) => entry === "ppt/presentation.xml")[0];
  if (presEntry) {
    const szMatch = presEntry.data.toString("utf8").match(/<p:sldSz\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
    if (szMatch) {
      slideW = Number(szMatch[1]) || slideW;
      slideH = Number(szMatch[2]) || slideH;
    }
  }

  const mediaEntries = readZipEntries(buffer, (entry) => /^ppt\/media\/.+\.(png|jpe?g|gif|webp|svg)$/i.test(entry));
  const mediaByPath = new Map<string, string>();
  for (const m of mediaEntries) {
    if (m.data.length > 2 * 1024 * 1024) continue;
    mediaByPath.set(m.name, `data:${mediaMimeFromPath(m.name)};base64,${m.data.toString("base64")}`);
  }

  const relEntries = readZipEntries(buffer, (entry) => /^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/i.test(entry));
  const relsBySlideNum = new Map<string, Map<string, string>>();
  for (const rel of relEntries) {
    const numMatch = rel.name.match(/slide(\d+)\.xml\.rels$/i);
    if (!numMatch) continue;
    const map = new Map<string, string>();
    const relXml = rel.data.toString("utf8");
    const relRegex = /<Relationship\b[^>]*Id="(rId[^"]+)"[^>]*Target="([^"]+)"/g;
    let rm: RegExpExecArray | null;
    while ((rm = relRegex.exec(relXml)) !== null) {
      const normalized = rm[2].replace(/^\.\.\//, "ppt/").replace(/^\//, "");
      map.set(rm[1], normalized.startsWith("ppt/") ? normalized : `ppt/slides/${normalized}`);
    }
    relsBySlideNum.set(numMatch[1], map);
  }

  const noteEntries = readZipEntries(buffer, (entry) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(entry));
  const notesByNum = new Map<string, string>();
  for (const note of noteEntries) {
    const numMatch = note.name.match(/notesSlide(\d+)\.xml$/i);
    if (!numMatch) continue;
    const paras = extractParagraphsFromXml(note.data.toString("utf8"));
    if (paras.length > 0) notesByNum.set(numMatch[1], paras.join("\n"));
  }

  return slideEntries.map((entry, idx) => {
    const xml = entry.data.toString("utf8");
    const numMatch = entry.name.match(/slide(\d+)\.xml$/i);
    const slideNum = numMatch ? numMatch[1] : String(idx + 1);
    const relMap = relsBySlideNum.get(slideNum) ?? new Map<string, string>();
    const visual = extractVisualSlide(xml, slideW, slideH, relMap, mediaByPath);

    // Prefer explicit title/ctrTitle shape if present
    let title = "";
    const shapes = xml.match(/<p:sp\b[\s\S]*?<\/p:sp>/g) ?? [];
    const bodyParagraphs: string[] = [];

    for (const sp of shapes) {
      const isTitle = /<p:ph\b[^>]*type="(?:title|ctrTitle)"/i.test(sp);
      const paras = extractParagraphsFromXml(sp);
      if (isTitle && paras.length > 0 && !title) {
        title = paras.join(" ");
      } else {
        bodyParagraphs.push(...paras);
      }
    }

    if (!title) {
      const allParas = bodyParagraphs.length > 0 ? bodyParagraphs : extractParagraphsFromXml(xml);
      title = allParas[0] ?? `Slide ${idx + 1}`;
      return {
        id: `pptx-slide-${slideNum}`,
        title,
        bulletPoints: allParas.slice(1, 13),
        speakerNotes: notesByNum.get(slideNum) ?? "",
        visual: visual.elements.length > 0 ? visual : undefined,
      };
    }

    return {
      id: `pptx-slide-${slideNum}`,
      title,
      bulletPoints: bodyParagraphs.slice(0, 12),
      speakerNotes: notesByNum.get(slideNum) ?? "",
      visual: visual.elements.length > 0 ? visual : undefined,
    };
  });
}
