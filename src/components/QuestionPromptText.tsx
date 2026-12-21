import type { ReactNode } from "react";

const BLANK_TOKEN_RE = /^\[Blank\s+(\d+)\]$/i;

/**
 * Returns true when the prompt text contains a pipe-delimited table with at least
 * one `[Blank N]` placeholder cell (so quiz players can render inputs inline).
 */
export function hasInlineTableBlanks(text: string): boolean {
  const normalized = text
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!normalized) return false;
  return normalized.split(/\n\n+/).some((block) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const tableLines = lines.length >= 2 && /^Table:?$/i.test(lines[0]) ? lines.slice(1) : lines;
    const pipeLines = tableLines.filter((l) => l.includes("|"));
    if (tableLines.length < 2 || pipeLines.length !== tableLines.length) return false;
    return pipeLines.some((l) => /\[Blank\s+\d+\]/i.test(l));
  });
}

/**
 * Renders a quiz/question prompt while preserving line breaks and automatically
 * formatting pipe-delimited `Table:` blocks as clean, responsive HTML tables.
 * When `renderBlank` is provided, `[Blank N]` cells inside tables render that
 * interactive input inline in the exact row & column position.
 */
export default function QuestionPromptText({
  text,
  prefix,
  className = "",
  renderBlank,
}: {
  text: string;
  prefix?: string;
  className?: string;
  renderBlank?: (blankIndex: number) => ReactNode;
}) {
  const normalized = text
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!normalized) return null;

  const blocks = normalized.split(/\n\n+/);

  function renderBlock(block: string, key: number, isFirst: boolean) {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    let heading: string | null = null;
    let tableLines = lines;

    if (lines.length >= 2 && /^Table:?$/i.test(lines[0])) {
      heading = lines[0];
      tableLines = lines.slice(1);
    }

    const pipeLines = tableLines.filter((l) => l.includes("|"));
    const isTable = tableLines.length >= 2 && pipeLines.length >= 2 && pipeLines.length === tableLines.length;

    if (isTable) {
      const cleanedRows = tableLines
        .filter((l) => !/^\|?\s*[-:]+(\s*\|\s*[-:]+)+\s*\|?$/.test(l))
        .map((l) =>
          l
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim()),
        );
      const [headerRow, ...bodyRows] = cleanedRows;

      return (
        <div key={key} className="mt-3 space-y-1.5">
          {heading && (
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {heading}
            </p>
          )}
          <div className="w-full max-w-full overflow-x-auto rounded-xl border border-slate-300 bg-white dark:border-white/15 dark:bg-slate-900">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              {headerRow && (
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">
                    {headerRow.map((cell, ci) => (
                      <th
                        key={ci}
                        className="border-b border-r border-slate-200 px-3 py-2 font-extrabold text-slate-800 last:border-r-0 dark:border-white/10 dark:text-slate-100"
                      >
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr
                    key={ri}
                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-white/[0.03]"
                  >
                    {row.map((cell, ci) => {
                      const match = renderBlank ? cell.match(BLANK_TOKEN_RE) : null;
                      const blankIdx = match ? Number.parseInt(match[1], 10) - 1 : -1;
                      return (
                        <td
                          key={ci}
                          className="border-b border-r border-slate-200 px-2.5 py-2 font-medium text-slate-700 last:border-r-0 dark:border-white/10 dark:text-slate-200"
                        >
                          {match && blankIdx >= 0 ? renderBlank!(blankIdx) : cell}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    return (
      <p key={key} className={`whitespace-pre-line break-words ${key > 0 ? "mt-2" : ""}`}>
        {isFirst && prefix ? `${prefix}${block}` : block}
      </p>
    );
  }

  return (
    <div className={`w-full min-w-0 ${className}`}>
      {blocks.map((block, idx) => renderBlock(block, idx, idx === 0))}
    </div>
  );
}
