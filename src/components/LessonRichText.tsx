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

export default function LessonRichText({ content }: { content: string }) {
  const segments = splitCodeSegments(content);
  return (
    <div className="space-y-3">
      {segments.map((seg, idx) =>
        seg.kind === "code" ? (
          <LessonCodeBlock key={idx} code={seg.code} language={seg.language} caption={seg.caption} />
        ) : (
          <div
            key={idx}
            className="prose prose-indigo max-w-none text-lg font-medium leading-relaxed whitespace-pre-line text-slate-900 dark:font-normal dark:text-slate-200"
          >
            {seg.text}
          </div>
        ),
      )}
    </div>
  );
}
