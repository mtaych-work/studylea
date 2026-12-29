"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";

const LANG_META: Record<string, { label: string; ext: string }> = {
  js: { label: "JavaScript", ext: "js" },
  javascript: { label: "JavaScript", ext: "js" },
  jsx: { label: "JavaScript (JSX)", ext: "jsx" },
  ts: { label: "TypeScript", ext: "ts" },
  typescript: { label: "TypeScript", ext: "ts" },
  tsx: { label: "TypeScript (TSX)", ext: "tsx" },
  py: { label: "Python", ext: "py" },
  python: { label: "Python", ext: "py" },
  html: { label: "HTML", ext: "html" },
  css: { label: "CSS", ext: "css" },
  sql: { label: "SQL", ext: "sql" },
  java: { label: "Java", ext: "java" },
  c: { label: "C", ext: "c" },
  cpp: { label: "C++", ext: "cpp" },
  cs: { label: "C#", ext: "cs" },
  json: { label: "JSON", ext: "json" },
  bash: { label: "Bash", ext: "sh" },
  sh: { label: "Shell", ext: "sh" },
};

function resolveLanguage(rawLang: string, code: string): { label: string; ext: string } {
  const key = rawLang.trim().toLowerCase();
  if (key && LANG_META[key]) return LANG_META[key];
  if (key) return { label: key.toUpperCase(), ext: key.replace(/[^a-z0-9]/g, "") || "txt" };

  // Basic heuristic when code fence has no language tag
  if (/^\s*<[a-z!]/i.test(code)) return { label: "HTML", ext: "html" };
  if (/\bdef\s+\w+\s*\(|:\s*\n\s+/.test(code) && !/[{}]/.test(code)) return { label: "Python", ext: "py" };
  if (/\b(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b/i.test(code)) return { label: "SQL", ext: "sql" };
  if (/\b(function|const|let|var|console\.log|=>)\b/.test(code)) return { label: "JavaScript", ext: "js" };
  return { label: "Code", ext: "txt" };
}

const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:function|const|let|var|return|if|else|for|while|switch|case|break|continue|class|extends|import|export|from|default|async|await|try|catch|throw|new|typeof|instanceof|in|of|def|elif|pass|True|False|None|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|JOIN|ON|GROUP BY|ORDER BY|public|private|static|void|int|string|boolean|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*(?=\s*\())/g;

function highlightLine(line: string): ReactNode[] {
  if (!line) return [" "];
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    let cls = "text-sky-300";
    if (token.startsWith("//") || token.startsWith("/*") || token.startsWith("#")) {
      cls = "italic text-slate-400";
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) {
      cls = "text-emerald-300";
    } else if (/^\d/.test(token)) {
      cls = "text-amber-300";
    } else if (/^(true|false|null|undefined|True|False|None)$/.test(token)) {
      cls = "text-orange-300";
    } else if (
      /^(function|const|let|var|return|if|else|for|while|switch|case|break|continue|class|extends|import|export|from|default|async|await|try|catch|throw|new|typeof|instanceof|in|of|def|elif|pass|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|JOIN|ON|GROUP BY|ORDER BY|public|private|static|void|int|string|boolean)$/.test(
        token,
      )
    ) {
      cls = "font-semibold text-fuchsia-300";
    }

    nodes.push(
      <span key={`${match.index}-${token}`} className={cls}>
        {token}
      </span>,
    );
    lastIdx = TOKEN_REGEX.lastIndex;
  }

  if (lastIdx < line.length) {
    nodes.push(line.slice(lastIdx));
  }
  return nodes;
}

export function LessonCodeBlock({
  code,
  language = "",
  caption = "",
}: {
  code: string;
  language?: string;
  caption?: string;
}) {
  const [copied, setCopied] = useState(false);
  const meta = resolveLanguage(language, code);
  const normalizedCode = code.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  const lines = normalizedCode.split("\n");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(normalizedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  function handleDownload() {
    const blob = new Blob([normalizedCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `code-example.${meta.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <figure className="my-4 overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d1117] text-slate-100 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 bg-[#161b22] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
          </span>
          <span className="rounded-md bg-slate-800 px-2.5 py-0.5 text-xs font-bold tracking-wide text-teal-300 ring-1 ring-slate-600/70">
            {meta.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </div>

      <div className="overflow-x-auto py-3">
        <table className="w-full border-collapse font-mono text-sm leading-6">
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx} className="hover:bg-white/[0.03]">
                <td className="w-12 select-none border-r border-slate-800 px-3 text-right text-xs text-slate-500">
                  {idx + 1}
                </td>
                <td className="whitespace-pre px-4 text-slate-100">
                  {highlightLine(line)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {caption.trim() && (
        <figcaption className="border-t border-slate-700/80 bg-[#161b22] px-4 py-2 text-xs font-semibold text-slate-300">
          {caption.trim()}
        </figcaption>
      )}
    </figure>
  );
}

type Segment =
  | { kind: "text"; text: string }
  | { kind: "code"; language: string; caption: string; code: string };

function parseCodeFenceHeader(header: string): { language: string; caption: string } {
  const trimmed = header.trim();
  if (!trimmed) return { language: "", caption: "" };

  const attrMatch = trimmed.match(/^(?:([a-zA-Z0-9_+-]+)\s+)?(?:title|caption)=["']([^"']+)["']/i);
  if (attrMatch) {
    return { language: attrMatch[1] ?? "", caption: attrMatch[2].trim() };
  }

  const colonMatch = trimmed.match(/^([a-zA-Z0-9_+-]*)\s*:\s*(.+)$/);
  if (colonMatch) {
    return { language: colonMatch[1] ?? "", caption: colonMatch[2].trim() };
  }

  const [lang, ...rest] = trimmed.split(/\s+/);
  return { language: lang ?? "", caption: rest.join(" ").trim() };
}

function splitCodeSegments(content: string): Segment[] {
  const regex = /```([^\n]*)\n([\s\S]*?)```/g;
  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const textPart = content.slice(lastIndex, match.index).trim();
      if (textPart) segments.push({ kind: "text", text: textPart });
    }
    const { language, caption } = parseCodeFenceHeader(match[1] || "");
    segments.push({
      kind: "code",
      language,
      caption,
      code: match[2],
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < content.length) {
    const rest = content.slice(lastIndex).trim();
    if (rest) segments.push({ kind: "text", text: rest });
  }

  return segments.length > 0 ? segments : [{ kind: "text", text: content }];
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`md-${keyIdx++}`}
          className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[0.9em] font-semibold text-teal-900 dark:bg-white/10 dark:text-teal-200"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`md-${keyIdx++}`} className="font-bold text-slate-950 dark:text-white">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`md-${keyIdx++}`} className="italic">
          {renderInlineMarkdown(token.slice(1, -1))}
        </em>,
      );
    }
    last = regex.lastIndex;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|");
  return cells.length > 0 && cells.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
}

function splitMarkdownTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function renderMarkdownBlocks(text: string): ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nodes: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      if (nodes.length > 0) {
        nodes.push(<div key={`b-${blockKey++}`} className="h-4" aria-hidden="true" />);
      }
      i += 1;
      continue;
    }

    // Explicit line-break delimiter (<br>, <br/>, <br />)
    if (/^<br\s*\/?>$/i.test(trimmed)) {
      nodes.push(<div key={`b-${blockKey++}`} className="h-4" aria-hidden="true" />);
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const body = headingMatch[2].trim();
      const cls =
        level === 1
          ? "mt-4 mb-2 text-2xl font-black text-slate-900 dark:text-white"
          : level === 2
            ? "mt-4 mb-1.5 text-xl font-extrabold text-slate-900 dark:text-white"
            : "mt-3 mb-1 text-lg font-bold text-slate-900 dark:text-slate-100";
      nodes.push(
        <div key={`b-${blockKey++}`} className={cls}>
          {renderInlineMarkdown(body)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Pipe-delimited Markdown table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      const headers = splitMarkdownTableRow(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        bodyRows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      nodes.push(
        <div
          key={`b-${blockKey++}`}
          className="my-3 overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/15"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-900 dark:border-white/15 dark:bg-slate-800/80 dark:text-white">
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-4 py-2.5 font-extrabold">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/10">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="bg-white/60 dark:bg-white/[0.02]">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 align-top text-slate-800 dark:text-slate-200">
                      {renderInlineMarkdown(row[cIdx] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ul key={`b-${blockKey++}`} className="my-2 list-disc space-y-1.5 pl-6 text-base leading-relaxed text-slate-800 dark:text-slate-200">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      nodes.push(
        <ol key={`b-${blockKey++}`} className="my-2 list-decimal space-y-1.5 pl-6 text-base leading-relaxed text-slate-800 dark:text-slate-200">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (collect consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^<br\s*\/?>$/i.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      nodes.push(
        <p key={`b-${blockKey++}`} className="text-base leading-relaxed text-slate-800 dark:text-slate-200">
          {paraLines.map((pLine, pIdx) => (
            <span key={pIdx}>
              {pIdx > 0 && <br />}
              {renderInlineMarkdown(pLine)}
            </span>
          ))}
        </p>,
      );
    }
  }

  return nodes;
}

export default function LessonRichText({ content }: { content: string }) {
  const segments = splitCodeSegments(content);
  return (
    <div className="space-y-3">
      {segments.map((seg, idx) =>
        seg.kind === "code" ? (
          <LessonCodeBlock key={idx} code={seg.code} language={seg.language} caption={seg.caption} />
        ) : (
          <div key={idx} className="space-y-2">
            {renderMarkdownBlocks(seg.text)}
          </div>
        ),
      )}
    </div>
  );
}
