export type QuestionCodeParts = {
  before: string;
  code: string;
  language?: string;
  after: string;
};

const FENCED_CODE_RE = /```([a-zA-Z0-9_+-]*)\s*\n?([\s\S]*?)```/;
const INLINE_CODE_START_RE = /\b(function\s+[a-zA-Z_$][\w$]*\s*\([^)]*\)\s*\{|class\s+[a-zA-Z_$][\w$]*(?:\s+extends\s+[a-zA-Z_$][\w$]*)?\s*\{|(?:public|private|protected)\s+(?:static\s+)?[\w<>\[\]]+\s+[a-zA-Z_$][\w$]*\s*\([^)]*\)\s*\{|(?:for|while)\s*\([^)]*\)\s*\{)/;

function formatSingleLineCode(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes("\n")) return trimmed;
  if (!trimmed.includes("{") && !trimmed.includes(";")) return trimmed;

  const lines: string[] = [];
  let indent = 0;
  let current = "";
  let inString: string | null = null;
  let parenDepth = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const prev = trimmed[i - 1];

    if (inString) {
      current += ch;
      if (ch === inString && prev !== "\\") inString = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch;
      current += ch;
      continue;
    }
    if (ch === "(") {
      parenDepth++;
      current += ch;
      continue;
    }
    if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      current += ch;
      continue;
    }

    if (ch === "{") {
      current += "{";
      const line = current.trim();
      if (line) lines.push(`${"  ".repeat(indent)}${line}`);
      indent++;
      current = "";
      continue;
    }
    if (ch === "}") {
      const beforeClose = current.trim();
      if (beforeClose) lines.push(`${"  ".repeat(indent)}${beforeClose}`);
      indent = Math.max(0, indent - 1);
      current = "}";
      const nextNonSpace = trimmed.slice(i + 1).trimStart();
      if (!nextNonSpace.startsWith("else") && !nextNonSpace.startsWith("catch") && !nextNonSpace.startsWith("finally") && !nextNonSpace.startsWith(";")) {
        lines.push(`${"  ".repeat(indent)}}`);
        current = "";
      }
      continue;
    }
    if (ch === ";" && parenDepth === 0) {
      current += ";";
      const line = current.trim();
      if (line) lines.push(`${"  ".repeat(indent)}${line}`);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) lines.push(`${"  ".repeat(indent)}${tail}`);
  return lines.join("\n");
}

function findMatchingBraceEnd(text: string, openBraceIndex: number): number {
  let depth = 0;
  let inString: string | null = null;

  for (let i = openBraceIndex; i < text.length; i++) {
    const ch = text[i];
    const prev = text[i - 1];
    if (inString) {
      if (ch === inString && prev !== "\\") inString = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inString = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function detectLanguage(code: string): string | undefined {
  if (/\bfunction\s+\w+\s*\(|\bconst\s+\w+\s*=|\blet\s+\w+\s*=|Math\.floor|===/.test(code)) return "javascript";
  if (/\bdef\s+\w+\s*\(|\belif\b|print\(/.test(code)) return "python";
  if (/\bpublic\s+static\b|\bSystem\.out\./.test(code)) return "java";
  if (/\bSELECT\b.+\bFROM\b/i.test(code)) return "sql";
  return undefined;
}

/**
 * Extracts a code snippet either from the explicit `code` field, a fenced markdown block,
 * or an inline brace-delimited code block embedded inside a question prompt.
 */
export function extractQuestionCodeParts(
  prompt: string,
  explicitCode?: string | null,
  explicitLanguage?: string | null,
): QuestionCodeParts {
  const trimmedPrompt = prompt ?? "";
  if (explicitCode && explicitCode.trim()) {
    const code = formatSingleLineCode(explicitCode);
    return {
      before: trimmedPrompt,
      code,
      language: explicitLanguage?.trim() || detectLanguage(code),
      after: "",
    };
  }

  const fencedMatch = FENCED_CODE_RE.exec(trimmedPrompt);
  if (fencedMatch) {
    const before = trimmedPrompt.slice(0, fencedMatch.index).trim();
    const after = trimmedPrompt.slice(fencedMatch.index + fencedMatch[0].length).trim();
    const code = fencedMatch[2].trim();
    return {
      before,
      code,
      language: fencedMatch[1].trim() || explicitLanguage?.trim() || detectLanguage(code),
      after,
    };
  }

  const inlineMatch = INLINE_CODE_START_RE.exec(trimmedPrompt);
  if (inlineMatch) {
    const startIdx = inlineMatch.index;
    const openBraceIdx = trimmedPrompt.indexOf("{", startIdx);
    if (openBraceIdx !== -1) {
      const closeBraceIdx = findMatchingBraceEnd(trimmedPrompt, openBraceIdx);
      if (closeBraceIdx !== -1) {
        const rawCode = trimmedPrompt.slice(startIdx, closeBraceIdx + 1).trim();
        if (rawCode.length >= 25 && (rawCode.includes(";") || rawCode.includes("\n"))) {
          const before = trimmedPrompt.slice(0, startIdx).trim();
          const after = trimmedPrompt.slice(closeBraceIdx + 1).trim();
          return {
            before,
            code: formatSingleLineCode(rawCode),
            language: explicitLanguage?.trim() || detectLanguage(rawCode),
            after,
          };
        }
      }
    }
  }

  return { before: trimmedPrompt, code: "", after: "" };
}
