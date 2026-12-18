import zlib from "zlib";

type ZipEntry = { name: string; data: Buffer };

/** Minimal ZIP reader using Node's built-in zlib for .docx, .pptx, and .xlsx files. */
function readZipEntries(buffer: Buffer, filterFn: (name: string) => boolean): ZipEntry[] {
  const entries: ZipEntry[] = [];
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
