// Generates a 100% standalone, offline interactive HTML quiz application.
// No external network calls, CDNs, fonts, or links back to StudyLea are included.

import { extractAndSanitizeSvg } from "@/lib/svg-sanitize";
import { QUESTION_FORMAT_LABELS, type QuizQuestion } from "@/lib/quiz-types";

export type QuizExportInput = {
  title: string;
  description?: string | null;
  durationMinutes?: number | null;
  questions: QuizQuestion[];
};

export function slugifyQuizFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "quiz"
  );
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function sanitizeQuestionForExport(q: QuizQuestion): QuizQuestion {
  const sanitizedSvg = q.diagramSvg ? extractAndSanitizeSvg(q.diagramSvg) : null;
  return {
    id: q.id,
    type: q.type,
    topic: q.topic || "General",
    isActive: true,
    prompt: q.prompt,
    ...(Array.isArray(q.options) ? { options: q.options } : {}),
    ...(Array.isArray(q.optionImages) ? { optionImages: q.optionImages } : {}),
    ...(typeof q.correctAnswer === "number" ? { correctAnswer: q.correctAnswer } : {}),
    ...(Array.isArray(q.correctAnswers) ? { correctAnswers: q.correctAnswers } : {}),
    ...(Array.isArray(q.blanks) ? { blanks: q.blanks } : {}),
    ...(Array.isArray(q.pairs) ? { pairs: q.pairs } : {}),
    ...(Array.isArray(q.rightOptions) ? { rightOptions: q.rightOptions } : {}),
    ...(q.expectedAnswer ? { expectedAnswer: q.expectedAnswer } : {}),
    ...(Array.isArray(q.acceptedKeywords) ? { acceptedKeywords: q.acceptedKeywords } : {}),
    ...(q.code ? { code: q.code } : {}),
    ...(q.language ? { language: q.language } : {}),
    ...(sanitizedSvg ? { diagramSvg: sanitizedSvg } : {}),
    ...(sanitizedSvg && q.diagramCaption ? { diagramCaption: q.diagramCaption } : {}),
    ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
    ...(q.imageUrl && q.imageCaption ? { imageCaption: q.imageCaption } : {}),
    ...(q.explanation ? { explanation: q.explanation } : {}),
  };
}

export function buildQuizExportHtml(input: QuizExportInput): string {
  const title = input.title.trim() || "Interactive Quiz";
  const description = (input.description ?? "").trim();
  const durationMinutes =
    typeof input.durationMinutes === "number" && input.durationMinutes > 0
      ? Math.floor(input.durationMinutes)
      : null;
  const questions = input.questions.map(sanitizeQuestionForExport);

  const payload = {
    title,
    description,
    durationMinutes,
    exportedAt: new Date().toISOString(),
    formatLabels: QUESTION_FORMAT_LABELS,
    questions,
  };

  const json = safeJsonForScript(payload);
  const safeTitle = escapeHtmlAttr(title);

  return String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<title>${safeTitle}</title>
<style>
  :root {
    --bg: #f5f7f2;
    --surface: #ffffff;
    --surface-muted: #f8fafc;
    --surface-alt: #f1f5f9;
    --border: #e2e8f0;
    --border-strong: #cbd5e1;
    --text: #0f172a;
    --text-muted: #475569;
    --text-soft: #64748b;
    --navy: #0f2740;
    --teal: #0f766e;
    --teal-hover: #115e59;
    --teal-soft: #f0fdfa;
    --teal-border: #99f6e4;
    --teal-text: #115e59;
    --ok-bg: #ecfdf5;
    --ok-border: #a7f3d0;
    --ok-text: #065f46;
    --ok-badge: #d1fae5;
    --bad-bg: #fff1f2;
    --bad-border: #fecdd3;
    --bad-text: #9f1239;
    --bad-badge: #ffe4e6;
    --warn-bg: #fef3c7;
    --warn-border: #fcd34d;
    --warn-text: #92400e;
    --code-bg: #020617;
    --code-bar: #0f172a;
    --code-text: #f1f5f9;
    --shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
  }
  html.dark {
    --bg: #0f1919;
    --surface: #1e293b;
    --surface-muted: #162032;
    --surface-alt: rgba(255, 255, 255, 0.06);
    --border: rgba(255, 255, 255, 0.12);
    --border-strong: rgba(255, 255, 255, 0.22);
    --text: #f8fafc;
    --text-muted: #cbd5e1;
    --text-soft: #94a3b8;
    --navy: #ffffff;
    --teal: #0f766e;
    --teal-hover: #0d9488;
    --teal-soft: rgba(45, 212, 191, 0.12);
    --teal-border: rgba(94, 234, 212, 0.32);
    --teal-text: #5eead4;
    --ok-bg: rgba(6, 78, 59, 0.28);
    --ok-border: rgba(52, 211, 153, 0.35);
    --ok-text: #6ee7b7;
    --ok-badge: rgba(16, 185, 129, 0.22);
    --bad-bg: rgba(136, 19, 55, 0.28);
    --bad-border: rgba(251, 113, 133, 0.35);
    --bad-text: #fda4af;
    --bad-badge: rgba(244, 63, 94, 0.22);
    --warn-bg: rgba(245, 158, 11, 0.2);
    --warn-border: rgba(251, 191, 36, 0.4);
    --warn-text: #fde68a;
    --shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.5;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
    backdrop-filter: blur(8px);
  }
  .topbar-inner {
    max-width: 1120px;
    margin: 0 auto;
    padding: 0.75rem 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .topbar-title {
    font-size: 0.95rem;
    font-weight: 800;
    color: var(--navy);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-shrink: 0;
  }
  .container {
    max-width: 1120px;
    margin: 0 auto;
    padding: 1.5rem 1rem 3rem;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 1.25rem;
    padding: 1.5rem;
    box-shadow: var(--shadow);
  }
  @media (min-width: 640px) {
    .card { padding: 2rem; }
  }
  .stack { display: flex; flex-direction: column; gap: 1.25rem; }
  .eyebrow {
    margin: 0;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--teal-text);
  }
  h1 {
    margin: 0.25rem 0 0;
    font-size: 1.65rem;
    line-height: 1.2;
    font-weight: 900;
    color: var(--navy);
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 800;
    color: var(--navy);
  }
  .muted { color: var(--text-muted); }
  .soft { color: var(--text-soft); }
  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: 9999px;
    padding: 0.25rem 0.7rem;
    font-size: 0.75rem;
    font-weight: 700;
    background: var(--surface-alt);
    color: var(--text-muted);
    border: 1px solid var(--border);
  }
  .pill.teal {
    background: var(--teal-soft);
    color: var(--teal-text);
    border-color: var(--teal-border);
  }
  .pill.warn {
    background: var(--warn-bg);
    color: var(--warn-text);
    border-color: var(--warn-border);
  }
  .pill.ok {
    background: var(--ok-badge);
    color: var(--ok-text);
    border-color: var(--ok-border);
  }
  .pill.bad {
    background: var(--bad-badge);
    color: var(--bad-text);
    border-color: var(--bad-border);
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    border-radius: 0.75rem;
    padding: 0.65rem 1.15rem;
    font-size: 0.875rem;
    font-weight: 700;
    cursor: pointer;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    transition: background 0.15s, border-color 0.15s, opacity 0.15s;
  }
  .btn:hover:not(:disabled) { background: var(--surface-alt); }
  .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn.primary {
    background: var(--teal);
    border-color: var(--teal);
    color: #ffffff;
  }
  .btn.primary:hover:not(:disabled) {
    background: var(--teal-hover);
    border-color: var(--teal-hover);
  }
  .btn.sm { padding: 0.4rem 0.75rem; font-size: 0.78rem; border-radius: 0.6rem; }
  .btn.active-tab {
    background: var(--teal);
    border-color: var(--teal);
    color: #ffffff;
  }
  .info-list { margin: 0.5rem 0 0; padding-left: 1.25rem; font-size: 0.9rem; color: var(--text-muted); }
  .info-list li { margin-bottom: 0.35rem; }
  .timer {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
    font-weight: 800;
    padding: 0.3rem 0.75rem;
    border-radius: 9999px;
    background: var(--teal-soft);
    color: var(--teal-text);
    border: 1px solid var(--teal-border);
  }
  .timer.urgent {
    background: var(--bad-badge);
    color: var(--bad-text);
    border-color: var(--bad-border);
  }
  .quiz-layout {
    display: grid;
    grid-template-columns: 1fr;
    gap: 1.5rem;
    align-items: start;
  }
  .quiz-main-card { order: 1; }
  .nav-sidebar {
    order: 2;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 1.15rem;
    padding: 1.1rem;
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  @media (min-width: 900px) {
    .quiz-layout {
      grid-template-columns: 260px minmax(0, 1fr);
    }
    .nav-sidebar {
      order: 1;
      position: sticky;
      top: 4.5rem;
    }
    .quiz-main-card {
      order: 2;
    }
  }
  .nav-sidebar-title {
    margin: 0;
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-soft);
  }
  .nav-sidebar-count {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--text-muted);
  }
  .nav-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.45rem;
  }
  .nav-dot {
    height: 2.25rem;
    width: 100%;
    border-radius: 0.55rem;
    border: 1px solid var(--border-strong);
    background: var(--surface-muted);
    color: var(--text-muted);
    font-size: 0.78rem;
    font-weight: 800;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s, box-shadow 0.12s;
  }
  .nav-dot:hover {
    background: var(--surface-alt);
  }
  .nav-dot.answered {
    background: #2563eb;
    border-color: #2563eb;
    color: #ffffff;
  }
  .nav-dot.answered:hover {
    background: #1d4ed8;
    border-color: #1d4ed8;
  }
  .nav-dot.current {
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px #14b8a6;
  }
  .nav-legend {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-soft);
  }
  .nav-legend-item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .nav-swatch {
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 0.25rem;
    flex-shrink: 0;
  }
  .nav-swatch.answered { background: #2563eb; }
  .nav-swatch.unanswered { background: var(--surface-muted); border: 1px solid var(--border-strong); }
  .btn.full { width: 100%; }
  .progress-bar {
    height: 0.45rem;
    width: 100%;
    border-radius: 9999px;
    background: var(--surface-alt);
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    background: var(--teal);
    transition: width 0.2s ease;
  }
  .prompt { font-size: 1rem; font-weight: 700; color: var(--text); }
  .prompt p { margin: 0; white-space: pre-line; word-break: break-word; }
  .prompt p + p { margin-top: 0.65rem; }
  .table-wrap {
    margin-top: 0.75rem;
    width: 100%;
    overflow-x: auto;
    border: 1px solid var(--border-strong);
    border-radius: 0.75rem;
    background: var(--surface);
  }
  table.q-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
    text-align: left;
  }
  table.q-table th, table.q-table td {
    padding: 0.55rem 0.7rem;
    border-bottom: 1px solid var(--border);
    border-right: 1px solid var(--border);
    vertical-align: middle;
  }
  table.q-table th:last-child, table.q-table td:last-child { border-right: none; }
  table.q-table tbody tr:last-child td { border-bottom: none; }
  table.q-table th {
    background: var(--surface-alt);
    font-weight: 800;
    color: var(--text);
  }
  table.q-table tbody tr:nth-child(even) { background: var(--surface-muted); }
  .table-heading {
    margin: 0.75rem 0 0.25rem;
    font-size: 0.7rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-soft);
  }
  .code-box {
    border-radius: 0.75rem;
    border: 1px solid #334155;
    background: var(--code-bg);
    overflow: hidden;
  }
  .code-bar {
    padding: 0.35rem 0.8rem;
    background: var(--code-bar);
    border-bottom: 1px solid #1e293b;
    font-size: 0.65rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #5eead4;
  }
  .code-box pre {
    margin: 0;
    padding: 0.85rem;
    overflow-x: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.8rem;
    line-height: 1.55;
    color: var(--code-text);
  }
  figure.media-box {
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 0.75rem;
    background: #ffffff;
    padding: 0.75rem;
    text-align: center;
  }
  figure.media-box img {
    max-width: 100%;
    max-height: 20rem;
    object-fit: contain;
    border-radius: 0.5rem;
  }
  figure.media-box svg {
    max-width: 100%;
    max-height: 18rem;
    height: auto;
  }
  figure.media-box figcaption {
    margin-top: 0.5rem;
    padding-top: 0.45rem;
    border-top: 1px solid #e2e8f0;
    font-size: 0.75rem;
    font-weight: 600;
    color: #475569;
  }
  .opt-img {
    display: block;
    margin-top: 0.5rem;
    max-height: 10rem;
    max-width: 100%;
    width: auto;
    object-fit: contain;
    border-radius: 0.5rem;
    border: 1px solid var(--border);
    background: #ffffff;
  }
  .media-fallback {
    font-size: 0.75rem;
    font-style: italic;
    color: var(--text-soft);
    padding: 0.5rem;
    background: var(--surface-alt);
    border-radius: 0.5rem;
    margin-top: 0.35rem;
  }
  .options-list { display: flex; flex-direction: column; gap: 0.6rem; }
  .option-card {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    border: 1.5px solid var(--border);
    border-radius: 0.85rem;
    background: var(--surface);
    cursor: pointer;
    text-align: left;
    width: 100%;
    color: var(--text);
    transition: border-color 0.15s, background 0.15s;
  }
  .option-card:hover { background: var(--surface-muted); border-color: var(--border-strong); }
  .option-card.selected {
    border-color: var(--teal);
    background: var(--teal-soft);
  }
  .option-card input { margin-top: 0.2rem; accent-color: var(--teal); flex-shrink: 0; width: 1rem; height: 1rem; }
  .text-input, .blank-input {
    width: 100%;
    border: 1.5px solid var(--border-strong);
    border-radius: 0.65rem;
    padding: 0.55rem 0.75rem;
    font-size: 0.9rem;
    background: var(--surface);
    color: var(--text);
    font-family: inherit;
  }
  .text-input:focus, .blank-input:focus {
    outline: none;
    border-color: var(--teal);
    box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.18);
  }
  .blank-input.inline { min-width: 110px; padding: 0.35rem 0.55rem; font-size: 0.85rem; }
  .match-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 1rem;
  }
  @media (min-width: 640px) {
    .match-grid { grid-template-columns: 1fr 1fr; }
  }
  .match-col-label {
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-soft);
    margin: 0 0 0.5rem;
  }
  .match-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    padding: 0.7rem 0.85rem;
    border-radius: 0.75rem;
    border: 2px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    text-align: left;
    margin-bottom: 0.5rem;
  }
  .match-item.active-left {
    border-color: var(--teal);
    box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.22);
  }
  .match-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.5rem;
    height: 1.5rem;
    padding: 0 0.35rem;
    border-radius: 9999px;
    font-size: 0.7rem;
    font-weight: 800;
    flex-shrink: 0;
  }
  .pair-hint {
    font-size: 0.8rem;
    color: var(--text-soft);
    margin: 0;
  }
  .footer-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    border-top: 1px solid var(--border);
    padding-top: 1rem;
  }
  .score-box {
    border-radius: 1rem;
    border: 1px solid var(--teal-border);
    background: var(--teal-soft);
    padding: 0.85rem 1.25rem;
    text-align: right;
  }
  .score-box .label {
    margin: 0;
    font-size: 0.68rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--teal-text);
  }
  .score-box .value {
    margin: 0.1rem 0 0;
    font-size: 1.75rem;
    font-weight: 900;
    color: var(--navy);
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 0.75rem;
  }
  .stat-card {
    border-radius: 1rem;
    border: 1px solid var(--border);
    background: var(--surface-muted);
    padding: 0.9rem 1rem;
  }
  .stat-card.ok { border-color: var(--ok-border); background: var(--ok-bg); color: var(--ok-text); }
  .stat-card.bad { border-color: var(--bad-border); background: var(--bad-bg); color: var(--bad-text); }
  .stat-card .label { margin: 0; font-size: 0.72rem; font-weight: 700; opacity: 0.85; }
  .stat-card .num { margin: 0.15rem 0 0; font-size: 1.5rem; font-weight: 900; }
  .result-card {
    border-radius: 1rem;
    border: 1px solid var(--border);
    padding: 1.15rem;
  }
  .result-card.ok { border-color: var(--ok-border); background: var(--ok-bg); }
  .result-card.bad { border-color: var(--bad-border); background: var(--bad-bg); }
  .answer-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }
  @media (min-width: 640px) {
    .answer-grid { grid-template-columns: 1fr 1fr; }
  }
  .answer-box {
    border-radius: 0.75rem;
    border: 1px solid var(--border);
    background: var(--surface);
    padding: 0.75rem;
    font-size: 0.82rem;
  }
  .answer-box.ok { border-color: var(--ok-border); }
  .answer-box .k {
    margin: 0;
    font-size: 0.68rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-soft);
  }
  .answer-box .v { margin: 0.3rem 0 0; font-weight: 700; word-break: break-word; }
  .explanation {
    margin-top: 0.7rem;
    border-radius: 0.75rem;
    border: 1px solid var(--border);
    background: var(--surface);
    padding: 0.65rem 0.85rem;
    font-size: 0.82rem;
    color: var(--text-muted);
  }
  .header-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }
  .btn-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .error-banner {
    border-radius: 0.85rem;
    border: 1px solid var(--bad-border);
    background: var(--bad-bg);
    color: var(--bad-text);
    padding: 0.75rem 1rem;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .hidden { display: none !important; }
  @media print {
    .topbar, .no-print { display: none !important; }
    body { background: #ffffff; color: #0f172a; }
    .container { max-width: 100%; padding: 0; }
    .card, .result-card { box-shadow: none; break-inside: avoid; }
  }
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <div class="topbar-title" id="topbar-title"></div>
    <div class="topbar-actions">
      <span class="timer hidden" id="topbar-timer"></span>
      <button type="button" class="btn sm no-print" id="theme-toggle">Dark mode</button>
    </div>
  </div>
</header>
<main class="container" id="app"></main>

<script type="application/json" id="quiz-data">${json}</script>
<script>
(function () {
  "use strict";

  var DATA = JSON.parse(document.getElementById("quiz-data").textContent);
  var FORMAT_LABELS = DATA.formatLabels || {};
  var MATCH_COLORS = [
    { bg: "#eff6ff", border: "#3b82f6", text: "#1e3a8a", badgeBg: "#2563eb", badgeText: "#ffffff" },
    { bg: "#fffbeb", border: "#f59e0b", text: "#78350f", badgeBg: "#f59e0b", badgeText: "#0f172a" },
    { bg: "#ecfdf5", border: "#10b981", text: "#064e3b", badgeBg: "#059669", badgeText: "#ffffff" },
    { bg: "#fff1f2", border: "#f43f5e", text: "#881337", badgeBg: "#e11d48", badgeText: "#ffffff" },
    { bg: "#ecfeff", border: "#06b6d4", text: "#164e63", badgeBg: "#0891b2", badgeText: "#ffffff" },
    { bg: "#fff7ed", border: "#f97316", text: "#7c2d12", badgeBg: "#ea580c", badgeText: "#ffffff" },
    { bg: "#faf5ff", border: "#a855f7", text: "#581c87", badgeBg: "#9333ea", badgeText: "#ffffff" },
    { bg: "#f7fee7", border: "#84cc16", text: "#365314", badgeBg: "#65a30d", badgeText: "#ffffff" },
    { bg: "#fdf2f8", border: "#ec4899", text: "#831843", badgeBg: "#db2777", badgeText: "#ffffff" },
    { bg: "#eef2ff", border: "#6366f1", text: "#312e81", badgeBg: "#4f46e5", badgeText: "#ffffff" }
  ];

  var state = {
    stage: "instructions",
    questions: [],
    currentIdx: 0,
    answers: {},
    selectedLeft: {},
    deadline: null,
    timerId: null,
    startedAt: null,
    timedOut: false,
    elapsedSeconds: 0,
    results: [],
    score: 0,
    filter: "ALL",
    error: ""
  };

  var appEl = document.getElementById("app");
  var titleEl = document.getElementById("topbar-title");
  var timerEl = document.getElementById("topbar-timer");
  var themeBtn = document.getElementById("theme-toggle");
  titleEl.textContent = DATA.title;

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("offline-quiz-theme"); } catch (e) {}
    if (saved === "dark" || (!saved && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.classList.add("dark");
    }
    syncThemeLabel();
  }
  function syncThemeLabel() {
    themeBtn.textContent = document.documentElement.classList.contains("dark") ? "Light mode" : "Dark mode";
  }
  themeBtn.addEventListener("click", function () {
    document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("offline-quiz-theme", document.documentElement.classList.contains("dark") ? "dark" : "light");
    } catch (e) {}
    syncThemeLabel();
  });
  initTheme();

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "style" && typeof v === "string") node.setAttribute("style", v);
        else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, "");
        else node.setAttribute(k, String(v));
      });
    }
    if (children !== undefined && children !== null) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === undefined || c === null || c === false) return;
        node.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
      });
    }
    return node;
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function cloneAndShuffleQuestions(list) {
    return shuffle(list).map(function (raw) {
      var q = Object.assign({}, raw);
      if ((q.type === "MCQ_SINGLE" || q.type === "CODE_REVIEW") && Array.isArray(q.options) && typeof q.correctAnswer === "number") {
        var indexed = q.options.map(function (text, idx) {
          return { text: text, image: (q.optionImages && q.optionImages[idx]) || null, isCorrect: idx === q.correctAnswer };
        });
        var s = shuffle(indexed);
        q.options = s.map(function (x) { return x.text; });
        if (s.some(function (x) { return Boolean(x.image); })) q.optionImages = s.map(function (x) { return x.image; });
        else delete q.optionImages;
        q.correctAnswer = s.findIndex(function (x) { return x.isCorrect; });
      } else if (q.type === "MCQ_MULTI" && Array.isArray(q.options) && Array.isArray(q.correctAnswers)) {
        var set = {};
        q.correctAnswers.forEach(function (i) { set[i] = true; });
        var indexedM = q.options.map(function (text, idx) {
          return { text: text, image: (q.optionImages && q.optionImages[idx]) || null, isCorrect: Boolean(set[idx]) };
        });
        var sm = shuffle(indexedM);
        q.options = sm.map(function (x) { return x.text; });
        if (sm.some(function (x) { return Boolean(x.image); })) q.optionImages = sm.map(function (x) { return x.image; });
        else delete q.optionImages;
        var nextCorrect = [];
        sm.forEach(function (x, idx) { if (x.isCorrect) nextCorrect.push(idx); });
        q.correctAnswers = nextCorrect;
      } else if (q.type === "MATCHING" && Array.isArray(q.pairs)) {
        q.rightOptions = shuffle(q.pairs.map(function (p) { return p.right; }));
      }
      return q;
    });
  }

  function normalizeText(value) {
    return String(value || "").normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function normalizeAnswer(value) {
    var out = String(value || "")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3")
      .replace(/¹/g, "^1")
      .replace(/⁰/g, "^0")
      .replace(/⁴/g, "^4")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\*\*/g, "^")
      .replace(/\s+/g, " ")
      .replace(/[.;]+$/g, "")
      .trim();
    out = out.replace(/\s*([(),^+\-*/=])\s*/g, "$1");
    out = out.replace(/log_?2\s*\(?/g, function (m) { return m.charAt(m.length - 1) === "(" ? "log(" : "log"; });
    if (/^[oθω]\(/.test(out)) {
      out = out.replace(/log\(([^()]+)\)/g, "log$1").replace(/\s+/g, "");
    }
    return out;
  }

  function isAnswered(q, answer) {
    if (q.type === "MCQ_SINGLE" || (q.type === "CODE_REVIEW" && Array.isArray(q.options))) {
      return typeof answer === "number" && Math.floor(answer) === answer && answer >= 0;
    }
    if (q.type === "MCQ_MULTI") {
      return Array.isArray(answer) && answer.length > 0;
    }
    if (q.type === "FILL_BLANK") {
      var count = Array.isArray(q.blanks) ? q.blanks.length : 0;
      return Array.isArray(answer) && answer.length === count && answer.every(function (v) { return typeof v === "string" && v.trim().length > 0; });
    }
    if (q.type === "MATCHING") {
      if (!answer || typeof answer !== "object" || Array.isArray(answer) || !Array.isArray(q.pairs)) return false;
      return q.pairs.every(function (p) { return typeof answer[p.left] === "string" && answer[p.left].trim().length > 0; });
    }
    return typeof answer === "string" && answer.trim().length > 0;
  }

  function gradeQuestion(q, answer) {
    if (q.type === "MCQ_SINGLE" || (q.type === "CODE_REVIEW" && Array.isArray(q.options))) {
      return typeof answer === "number" && answer === q.correctAnswer;
    }
    if (q.type === "MCQ_MULTI") {
      if (!Array.isArray(answer) || !Array.isArray(q.correctAnswers)) return false;
      var uniq = Array.from(new Set(answer.filter(function (n) { return typeof n === "number"; }))).sort(function (a, b) { return a - b; });
      var exp = q.correctAnswers.slice().sort(function (a, b) { return a - b; });
      return uniq.length === exp.length && uniq.every(function (v, i) { return v === exp[i]; });
    }
    if (q.type === "FILL_BLANK") {
      if (!Array.isArray(answer) || !Array.isArray(q.blanks) || answer.length !== q.blanks.length) return false;
      var rawAlts = Array.isArray(q.acceptedKeywords) ? q.acceptedKeywords : [];
      var isMulti = q.blanks.length > 1;
      return q.blanks.every(function (expected, idx) {
        var val = typeof answer[idx] === "string" ? normalizeAnswer(answer[idx]) : "";
        if (!val) return false;
        if (val === normalizeAnswer(expected)) return true;
        var alts = isMulti
          ? String(rawAlts[idx] || "").split(",").map(normalizeAnswer).filter(Boolean)
          : rawAlts.map(normalizeAnswer).filter(Boolean);
        return alts.length > 0 && alts.some(function (alt) { return val === alt || val.indexOf(alt) !== -1; });
      });
    }
    if (q.type === "MATCHING") {
      if (!answer || typeof answer !== "object" || Array.isArray(answer) || !Array.isArray(q.pairs)) return false;
      return q.pairs.every(function (p) {
        var val = typeof answer[p.left] === "string" ? normalizeText(answer[p.left]) : "";
        return val === normalizeText(p.right);
      });
    }
    if (typeof answer !== "string") return false;
    var norm = normalizeAnswer(answer);
    if (!norm) return false;
    if (q.expectedAnswer && norm === normalizeAnswer(q.expectedAnswer)) return true;
    if (Array.isArray(q.acceptedKeywords) && q.acceptedKeywords.length > 0) {
      return q.acceptedKeywords.every(function (kw) { return norm.indexOf(normalizeAnswer(kw)) !== -1; });
    }
    return false;
  }

  function formatResult(q, answer) {
    var answered = isAnswered(q, answer);
    var isCorrect = answered && gradeQuestion(q, answer);
    var studentAnswer = "No answer provided";
    var correctAnswer = "";
    var studentAnswerImages = [];
    var correctAnswerImages = [];

    if ((q.type === "MCQ_SINGLE" || (q.type === "CODE_REVIEW" && Array.isArray(q.options))) && Array.isArray(q.options)) {
      if (typeof answer === "number" && q.options[answer] !== undefined) {
        studentAnswer = q.options[answer];
        if (q.optionImages && q.optionImages[answer]) studentAnswerImages.push(q.optionImages[answer]);
      }
      if (typeof q.correctAnswer === "number" && q.options[q.correctAnswer] !== undefined) {
        correctAnswer = q.options[q.correctAnswer];
        if (q.optionImages && q.optionImages[q.correctAnswer]) correctAnswerImages.push(q.optionImages[q.correctAnswer]);
      }
    } else if (q.type === "MCQ_MULTI" && Array.isArray(q.options)) {
      if (Array.isArray(answer) && answer.length > 0) {
        var pickedIdx = answer.filter(function (i) { return typeof i === "number" && q.options[i] !== undefined; });
        if (pickedIdx.length > 0) studentAnswer = pickedIdx.map(function (i) { return q.options[i]; }).join(", ");
        studentAnswerImages = pickedIdx.map(function (i) { return q.optionImages && q.optionImages[i]; }).filter(Boolean);
      }
      if (Array.isArray(q.correctAnswers) && q.correctAnswers.length > 0) {
        correctAnswer = q.correctAnswers.map(function (i) { return q.options[i]; }).filter(Boolean).join(", ");
        correctAnswerImages = q.correctAnswers.map(function (i) { return q.optionImages && q.optionImages[i]; }).filter(Boolean);
      }
    } else if (q.type === "FILL_BLANK") {
      if (Array.isArray(answer) && answer.some(function (v) { return typeof v === "string" && v.trim(); })) {
        studentAnswer = answer.map(function (v) { return typeof v === "string" && v.trim() ? v.trim() : "—"; }).join(" | ");
      }
      correctAnswer = (q.blanks || []).join(" | ");
    } else if (q.type === "MATCHING") {
      if (answer && typeof answer === "object" && !Array.isArray(answer)) {
        var hasAny = Object.keys(answer).some(function (k) { return typeof answer[k] === "string" && answer[k].trim(); });
        if (hasAny) {
          studentAnswer = (q.pairs || []).map(function (p) {
            return p.left + " \u2192 " + (typeof answer[p.left] === "string" && answer[p.left].trim() ? answer[p.left] : "—");
          }).join("; ");
        }
      }
      correctAnswer = (q.pairs || []).map(function (p) { return p.left + " \u2192 " + p.right; }).join("; ");
    } else {
      if (typeof answer === "string" && answer.trim()) studentAnswer = answer.trim();
      correctAnswer = q.expectedAnswer || (q.acceptedKeywords || []).join(", ");
    }

    return {
      questionId: q.id,
      type: q.type,
      topic: q.topic || "General",
      prompt: q.prompt,
      code: q.code || null,
      language: q.language || null,
      diagramSvg: q.diagramSvg || null,
      diagramCaption: q.diagramCaption || null,
      imageUrl: q.imageUrl || null,
      imageCaption: q.imageCaption || null,
      isCorrect: isCorrect,
      answered: answered,
      studentAnswer: studentAnswer,
      correctAnswer: correctAnswer,
      studentAnswerImages: studentAnswerImages,
      correctAnswerImages: correctAnswerImages,
      explanation: q.explanation || (correctAnswer ? "Correct answer: " + correctAnswer : null)
    };
  }

  function formatSingleLineCode(raw) {
    var trimmed = String(raw || "").trim();
    if (trimmed.indexOf("\n") !== -1) return trimmed;
    if (trimmed.indexOf("{") === -1 && trimmed.indexOf(";") === -1) return trimmed;
    var lines = [], indent = 0, current = "", inString = null, parenDepth = 0;
    for (var i = 0; i < trimmed.length; i++) {
      var ch = trimmed[i], prev = trimmed[i - 1];
      if (inString) {
        current += ch;
        if (ch === inString && prev !== "\\") inString = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "\x60") { inString = ch; current += ch; continue; }
      if (ch === "(") { parenDepth++; current += ch; continue; }
      if (ch === ")") { parenDepth = Math.max(0, parenDepth - 1); current += ch; continue; }
      if (ch === "{") {
        current += "{";
        if (current.trim()) lines.push(Array(indent + 1).join("  ") + current.trim());
        indent++;
        current = "";
        continue;
      }
      if (ch === "}") {
        if (current.trim()) lines.push(Array(indent + 1).join("  ") + current.trim());
        indent = Math.max(0, indent - 1);
        current = "}";
        var rest = trimmed.slice(i + 1).trimStart();
        if (!/^else|^catch|^finally|^;/.test(rest)) {
          lines.push(Array(indent + 1).join("  ") + "}");
          current = "";
        }
        continue;
      }
      if (ch === ";" && parenDepth === 0) {
        current += ";";
        if (current.trim()) lines.push(Array(indent + 1).join("  ") + current.trim());
        current = "";
        continue;
      }
      current += ch;
    }
    if (current.trim()) lines.push(Array(indent + 1).join("  ") + current.trim());
    return lines.join("\n");
  }

  function detectLang(code) {
    if (/\bfunction\s+\w+\s*\(|\bconst\s+\w+\s*=|\blet\s+\w+\s*=|Math\.floor|===/.test(code)) return "javascript";
    if (/\bdef\s+\w+\s*\(|\belif\b|print\(/.test(code)) return "python";
    if (/\bpublic\s+static\b|\bSystem\.out\./.test(code)) return "java";
    if (/\bSELECT\b.+\bFROM\b/i.test(code)) return "sql";
    return null;
  }

  function extractCodeParts(prompt, explicitCode, explicitLang) {
    var text = String(prompt || "");
    if (explicitCode && explicitCode.trim()) {
      var c = formatSingleLineCode(explicitCode);
      return { before: text, code: c, language: (explicitLang && explicitLang.trim()) || detectLang(c), after: "" };
    }
    var m = /\x60\x60\x60([a-zA-Z0-9_+-]*)\s*\n?([\s\S]*?)\x60\x60\x60/.exec(text);
    if (m) {
      var fc = m[2].trim();
      return {
        before: text.slice(0, m.index).trim(),
        code: fc,
        language: m[1].trim() || (explicitLang && explicitLang.trim()) || detectLang(fc),
        after: text.slice(m.index + m[0].length).trim()
      };
    }
    return { before: text, code: "", language: null, after: "" };
  }

  function hasInlineTableBlanks(text) {
    var norm = String(text || "").replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
    if (!norm) return false;
    return norm.split(/\n\n+/).some(function (block) {
      var lines = block.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      var tableLines = lines.length >= 2 && /^Table:?$/i.test(lines[0]) ? lines.slice(1) : lines;
      var pipeLines = tableLines.filter(function (l) { return l.indexOf("|") !== -1; });
      if (tableLines.length < 2 || pipeLines.length !== tableLines.length) return false;
      return pipeLines.some(function (l) { return /\[Blank\s+\d+\]/i.test(l); });
    });
  }

  function renderPrompt(text, renderBlankFn) {
    var wrap = el("div", { class: "prompt" });
    var norm = String(text || "").replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
    if (!norm) return wrap;
    norm.split(/\n\n+/).forEach(function (block) {
      var lines = block.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
      var heading = null;
      var tableLines = lines;
      if (lines.length >= 2 && /^Table:?$/i.test(lines[0])) {
        heading = lines[0];
        tableLines = lines.slice(1);
      }
      var pipeLines = tableLines.filter(function (l) { return l.indexOf("|") !== -1; });
      var isTable = tableLines.length >= 2 && pipeLines.length >= 2 && pipeLines.length === tableLines.length;
      if (isTable) {
        var rows = tableLines
          .filter(function (l) { return !/^\|?\s*[-:]+(\s*\|\s*[-:]+)+\s*\|?$/.test(l); })
          .map(function (l) {
            return l.replace(/^\|/, "").replace(/\|$/, "").split("|").map(function (c) { return c.trim(); });
          });
        var table = el("table", { class: "q-table" });
        if (rows[0]) {
          var trH = el("tr");
          rows[0].forEach(function (c) { trH.appendChild(el("th", null, c)); });
          table.appendChild(el("thead", null, trH));
        }
        var tbody = el("tbody");
        rows.slice(1).forEach(function (r) {
          var tr = el("tr");
          r.forEach(function (cell) {
            var bm = renderBlankFn ? cell.match(/^\[Blank\s+(\d+)\]$/i) : null;
            if (bm) {
              var idx = parseInt(bm[1], 10) - 1;
              tr.appendChild(el("td", null, idx >= 0 ? renderBlankFn(idx) : cell));
            } else {
              tr.appendChild(el("td", null, cell));
            }
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        if (heading) wrap.appendChild(el("p", { class: "table-heading" }, heading));
        wrap.appendChild(el("div", { class: "table-wrap" }, table));
      } else {
        wrap.appendChild(el("p", null, block));
      }
    });
    return wrap;
  }

  function renderCodeBlock(code, lang) {
    return el("div", { class: "code-box" }, [
      el("div", { class: "code-bar" }, lang ? lang.toUpperCase() : "CODE"),
      el("pre", null, el("code", null, code))
    ]);
  }

  function renderDiagram(svg, caption) {
    var box = el("div", { role: "img", "aria-label": caption || "Question diagram" });
    box.innerHTML = svg;
    var children = [box];
    if (caption) children.push(el("figcaption", null, caption));
    return el("figure", { class: "media-box" }, children);
  }

  function renderImage(src, caption, compact) {
    var img = el("img", {
      src: src,
      alt: caption || (compact ? "Option image" : "Question image"),
      class: compact ? "opt-img" : ""
    });
    var container = compact ? el("div") : el("figure", { class: "media-box" });
    img.addEventListener("error", function () {
      img.style.display = "none";
      container.appendChild(el("div", { class: "media-fallback" }, "Image unavailable offline."));
    });
    container.appendChild(img);
    if (!compact && caption) container.appendChild(el("figcaption", null, caption));
    return container;
  }

  function formatMMSS(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function formatElapsed(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m > 0 ? m + "m " + s + "s" : s + "s";
  }

  function stopTimer() {
    if (state.timerId !== null) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
    state.deadline = null;
    timerEl.classList.add("hidden");
    timerEl.classList.remove("urgent");
  }

  function startTimer() {
    stopTimer();
    if (!DATA.durationMinutes || DATA.durationMinutes <= 0) return;
    state.deadline = Date.now() + DATA.durationMinutes * 60000;
    var tick = function () {
      if (state.stage !== "active" || state.deadline === null) return;
      var rem = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
      timerEl.textContent = "Time left: " + formatMMSS(rem);
      timerEl.classList.remove("hidden");
      if (rem <= 60) timerEl.classList.add("urgent");
      else timerEl.classList.remove("urgent");
      if (rem <= 0) submitQuiz(true);
    };
    tick();
    state.timerId = window.setInterval(tick, 500);
  }

  function startQuiz() {
    state.questions = cloneAndShuffleQuestions(DATA.questions);
    state.currentIdx = 0;
    state.answers = {};
    state.selectedLeft = {};
    state.timedOut = false;
    state.elapsedSeconds = 0;
    state.results = [];
    state.score = 0;
    state.filter = "ALL";
    state.error = "";
    state.startedAt = Date.now();
    state.stage = "active";
    startTimer();
    render();
    window.scrollTo(0, 0);
  }

  function submitQuiz(timedOut) {
    if (state.stage !== "active") return;
    var qs = state.questions;
    if (!timedOut) {
      var unanswered = qs.filter(function (q) { return !isAnswered(q, state.answers[q.id]); }).length;
      if (unanswered > 0) {
        var ok = window.confirm("You still have " + unanswered + " unanswered " + (unanswered === 1 ? "question" : "questions") + ". Submit quiz anyway?");
        if (!ok) return;
      }
    }
    state.elapsedSeconds = state.startedAt ? Math.max(0, Math.round((Date.now() - state.startedAt) / 1000)) : 0;
    state.timedOut = Boolean(timedOut);
    stopTimer();
    state.results = qs.map(function (q) { return formatResult(q, state.answers[q.id]); });
    state.score = state.results.reduce(function (sum, r) { return sum + (r.isCorrect ? 1 : 0); }, 0);
    state.filter = "ALL";
    state.stage = "results";
    render();
    window.scrollTo(0, 0);
  }

  function uniqueValues(items) {
    var seen = {}, out = [];
    items.forEach(function (item) {
      if (item && !seen[item]) { seen[item] = true; out.push(item); }
    });
    return out;
  }

  function renderInstructions() {
    var topics = uniqueValues(DATA.questions.map(function (q) { return q.topic || "General"; }));
    var formats = uniqueValues(DATA.questions.map(function (q) { return q.type; }));
    var count = DATA.questions.length;

    var card = el("section", { class: "card stack" }, [
      el("div", null, [
        el("p", { class: "eyebrow" }, "Offline Interactive Quiz"),
        el("h1", null, DATA.title),
        DATA.description ? el("p", { class: "muted", style: "margin:0.5rem 0 0;" }, DATA.description) : null,
        el("div", { class: "meta-row" }, [
          el("span", { class: "pill teal" }, count + " " + (count === 1 ? "question" : "questions")),
          DATA.durationMinutes ? el("span", { class: "pill warn" }, DATA.durationMinutes + " min time limit") : el("span", { class: "pill" }, "Untimed"),
          topics.length > 0 ? el("span", { class: "pill" }, "Topics: " + topics.join(", ")) : null
        ])
      ]),
      el("div", null, [
        el("h2", null, "Instructions"),
        el("ul", { class: "info-list" }, [
          DATA.durationMinutes
            ? el("li", null, "The countdown timer starts when you click Start Quiz. When time reaches 0:00, the quiz will automatically submit and grade your answers.")
            : el("li", null, "This quiz has no time limit. Submit when you are ready to view your score and answers."),
          el("li", null, "Answer all questions using the Next and Previous buttons or the question navigator."),
          el("li", null, "Once submitted, you will receive your score, a breakdown of every question, the correct answers, and explanations."),
          el("li", null, "This file runs completely offline on your computer — no internet connection is required.")
        ])
      ]),
      formats.length > 0 ? el("div", null, [
        el("h2", null, "Question formats in this quiz"),
        el("div", { class: "meta-row" }, formats.map(function (f) {
          return el("span", { class: "pill" }, FORMAT_LABELS[f] || f);
        }))
      ]) : null,
      el("div", { class: "btn-row", style: "padding-top:0.5rem;border-top:1px solid var(--border);justify-content:flex-end;" }, [
        el("button", { type: "button", class: "btn primary", onClick: startQuiz }, "Start Quiz")
      ])
    ]);

    appEl.appendChild(card);
  }

  function renderActiveQuiz() {
    var qs = state.questions;
    var q = qs[state.currentIdx];
    var ans = state.answers[q.id];
    var answeredCount = qs.filter(function (item) { return isAnswered(item, state.answers[item.id]); }).length;
    var pct = qs.length > 0 ? Math.round((answeredCount / qs.length) * 100) : 0;

    var body = el("div", { class: "stack", style: "gap:1rem;" });
    body.appendChild(el("div", { class: "meta-row", style: "margin-top:0;align-items:center;" }, [
      el("strong", { style: "font-size:0.95rem;color:var(--navy);" }, "Question " + (state.currentIdx + 1) + " of " + qs.length),
      el("span", { class: "pill teal" }, (q.topic || "General") + " \u00b7 " + (FORMAT_LABELS[q.type] || q.type))
    ]));

    var codeParts = extractCodeParts(q.prompt, q.code, q.language);
    var useInlineBlanks = q.type === "FILL_BLANK" && hasInlineTableBlanks(codeParts.before);

    var makeBlankInput = function (blankIdx, inline) {
      var count = (q.blanks || []).length || 1;
      var input = el("input", {
        type: "text",
        class: inline ? "blank-input inline" : "blank-input",
        placeholder: "Blank " + (blankIdx + 1),
        value: (Array.isArray(ans) && typeof ans[blankIdx] === "string") ? ans[blankIdx] : ""
      });
      input.addEventListener("input", function () {
        var cur = Array.isArray(state.answers[q.id]) ? state.answers[q.id].slice() : [];
        while (cur.length < count) cur.push("");
        cur[blankIdx] = input.value;
        state.answers[q.id] = cur;
        updateProgressOnly();
      });
      return input;
    };

    if (useInlineBlanks) {
      body.appendChild(renderPrompt(codeParts.before, function (idx) { return makeBlankInput(idx, true); }));
    } else if (codeParts.before) {
      body.appendChild(renderPrompt(codeParts.before));
    }

    if (codeParts.code) body.appendChild(renderCodeBlock(codeParts.code, codeParts.language));
    if (codeParts.after) body.appendChild(renderPrompt(codeParts.after));
    if (q.diagramSvg) body.appendChild(renderDiagram(q.diagramSvg, q.diagramCaption));
    if (q.imageUrl) body.appendChild(renderImage(q.imageUrl, q.imageCaption, false));

    if ((q.type === "MCQ_SINGLE" || (q.type === "CODE_REVIEW" && Array.isArray(q.options))) && Array.isArray(q.options)) {
      var list = el("div", { class: "options-list" });
      q.options.forEach(function (optText, idx) {
        var selected = ans === idx;
        var radio = el("input", { type: "radio", name: "q_" + q.id, checked: selected });
        var labelContent = el("div", { style: "min-width:0;flex:1;" }, [
          el("div", { style: "font-weight:600;word-break:break-word;" }, optText),
          q.optionImages && q.optionImages[idx] ? renderImage(q.optionImages[idx], "Option " + (idx + 1), true) : null
        ]);
        var card = el("label", { class: "option-card" + (selected ? " selected" : "") }, [radio, labelContent]);
        radio.addEventListener("change", function () {
          state.answers[q.id] = idx;
          render();
        });
        list.appendChild(card);
      });
      body.appendChild(list);
    } else if (q.type === "MCQ_MULTI" && Array.isArray(q.options)) {
      body.appendChild(el("p", { class: "pair-hint" }, "Select all that apply."));
      var multiList = el("div", { class: "options-list" });
      var curArr = Array.isArray(ans) ? ans : [];
      q.options.forEach(function (optText, idx) {
        var checked = curArr.indexOf(idx) !== -1;
        var cb = el("input", { type: "checkbox", checked: checked });
        var content = el("div", { style: "min-width:0;flex:1;" }, [
          el("div", { style: "font-weight:600;word-break:break-word;" }, optText),
          q.optionImages && q.optionImages[idx] ? renderImage(q.optionImages[idx], "Option " + (idx + 1), true) : null
        ]);
        var card = el("label", { class: "option-card" + (checked ? " selected" : "") }, [cb, content]);
        cb.addEventListener("change", function () {
          var next = Array.isArray(state.answers[q.id]) ? state.answers[q.id].slice() : [];
          var pos = next.indexOf(idx);
          if (pos !== -1) next.splice(pos, 1);
          else next.push(idx);
          next.sort(function (a, b) { return a - b; });
          state.answers[q.id] = next;
          render();
        });
        multiList.appendChild(card);
      });
      body.appendChild(multiList);
    } else if (q.type === "FILL_BLANK") {
      if (!useInlineBlanks) {
        var bCount = (q.blanks || []).length || 1;
        var blanksWrap = el("div", { class: "stack", style: "gap:0.65rem;" });
        for (var bi = 0; bi < bCount; bi++) {
          blanksWrap.appendChild(el("label", { style: "display:block;" }, [
            el("span", { style: "display:block;font-size:0.78rem;font-weight:700;color:var(--text-soft);margin-bottom:0.25rem;" }, "Blank " + (bi + 1)),
            makeBlankInput(bi, false)
          ]));
        }
        body.appendChild(blanksWrap);
      } else {
        body.appendChild(el("p", { class: "pair-hint" }, "Fill in each blank directly in the table above."));
      }
    } else if (q.type === "MATCHING" && Array.isArray(q.pairs)) {
      var pairsMap = (ans && typeof ans === "object" && !Array.isArray(ans)) ? ans : {};
      var leftItems = q.pairs.map(function (p) { return p.left; });
      var rightItems = Array.isArray(q.rightOptions) ? q.rightOptions : q.pairs.map(function (p) { return p.right; });
      var activeLeft = state.selectedLeft[q.id] || null;
      var assignedColor = {};
      var rightToLeftIdx = {};
      leftItems.forEach(function (left, idx) {
        var r = pairsMap[left];
        if (r) {
          assignedColor[left] = idx;
          rightToLeftIdx[r] = idx;
        }
      });

      body.appendChild(el("p", { class: "pair-hint" }, "Click an item on the left, then click its match on the right. Click a paired left item to unpair it."));
      var grid = el("div", { class: "match-grid" });
      var leftCol = el("div", null, el("p", { class: "match-col-label" }, "Items"));
      var rightCol = el("div", null, el("p", { class: "match-col-label" }, "Matches"));

      leftItems.forEach(function (left, idx) {
        var c = assignedColor[left] !== undefined ? MATCH_COLORS[assignedColor[left] % MATCH_COLORS.length] : null;
        var isSel = activeLeft === left;
        var style = c ? "border-color:" + c.border + ";background:" + c.bg + ";color:" + c.text + ";" : "";
        var btn = el("button", {
          type: "button",
          class: "match-item" + (isSel ? " active-left" : ""),
          style: style,
          onClick: function () {
            if (isSel) {
              state.selectedLeft[q.id] = null;
            } else if (pairsMap[left]) {
              var nextMap = Object.assign({}, pairsMap);
              delete nextMap[left];
              state.answers[q.id] = nextMap;
              state.selectedLeft[q.id] = left;
            } else {
              state.selectedLeft[q.id] = left;
            }
            render();
          }
        }, [
          el("span", null, left),
          c ? el("span", { class: "match-badge", style: "background:" + c.badgeBg + ";color:" + c.badgeText + ";" }, String(idx + 1)) : el("span", { class: "match-badge", style: "background:var(--surface-alt);color:var(--text-soft);" }, String(idx + 1))
        ]);
        leftCol.appendChild(btn);
      });

      rightItems.forEach(function (right) {
        var pairIdx = rightToLeftIdx[right];
        var c = pairIdx !== undefined ? MATCH_COLORS[pairIdx % MATCH_COLORS.length] : null;
        var style = c ? "border-color:" + c.border + ";background:" + c.bg + ";color:" + c.text + ";" : "";
        var btn = el("button", {
          type: "button",
          class: "match-item",
          style: style,
          onClick: function () {
            if (!activeLeft) return;
            var nextMap = Object.assign({}, pairsMap);
            Object.keys(nextMap).forEach(function (k) {
              if (nextMap[k] === right) delete nextMap[k];
            });
            nextMap[activeLeft] = right;
            state.answers[q.id] = nextMap;
            state.selectedLeft[q.id] = null;
            render();
          }
        }, [
          el("span", null, right),
          c ? el("span", { class: "match-badge", style: "background:" + c.badgeBg + ";color:" + c.badgeText + ";" }, String(pairIdx + 1)) : null
        ]);
        rightCol.appendChild(btn);
      });

      grid.appendChild(leftCol);
      grid.appendChild(rightCol);
      body.appendChild(grid);
    } else {
      var textInput = el("input", {
        type: "text",
        class: "text-input",
        placeholder: q.type === "CODE_REVIEW" ? "Type the expected output or answer" : "Type your answer",
        value: typeof ans === "string" ? ans : ""
      });
      textInput.addEventListener("input", function () {
        state.answers[q.id] = textInput.value;
        updateProgressOnly();
      });
      body.appendChild(textInput);
    }

    var footer = el("div", { class: "footer-nav" }, [
      el("button", {
        type: "button",
        class: "btn",
        disabled: state.currentIdx === 0,
        onClick: function () { state.currentIdx--; render(); window.scrollTo(0, 0); }
      }, "Previous"),
      el("div", { class: "btn-row" }, [
        state.currentIdx < qs.length - 1
          ? el("button", {
              type: "button",
              class: "btn primary",
              onClick: function () { state.currentIdx++; render(); window.scrollTo(0, 0); }
            }, "Next")
          : el("button", {
              type: "button",
              class: "btn primary",
              onClick: function () { submitQuiz(false); }
            }, "Submit Quiz")
      ])
    ]);

    var qCard = el("section", { class: "card stack quiz-main-card", style: "min-width:0;justify-content:space-between;" }, [body, footer]);

    var sidebar = el("aside", { class: "nav-sidebar" }, [
      el("div", null, [
        el("h2", { class: "nav-sidebar-title" }, "Question Navigator"),
        el("p", { class: "nav-sidebar-count", id: "nav-answered-count" }, answeredCount + " / " + qs.length + " answered")
      ]),
      el("div", { class: "progress-bar" }, el("div", { class: "progress-fill", style: "width:" + pct + "%;" })),
      el("div", { class: "nav-grid" }, qs.map(function (item, idx) {
        var cls = "nav-dot";
        if (isAnswered(item, state.answers[item.id])) cls += " answered";
        if (idx === state.currentIdx) cls += " current";
        return el("button", {
          type: "button",
          class: cls,
          onClick: function () { state.currentIdx = idx; render(); window.scrollTo(0, 0); }
        }, String(idx + 1));
      })),
      el("div", { class: "nav-legend" }, [
        el("div", { class: "nav-legend-item" }, [el("span", { class: "nav-swatch answered" }), "Answered"]),
        el("div", { class: "nav-legend-item" }, [el("span", { class: "nav-swatch unanswered" }), "Unanswered"])
      ]),
      el("button", {
        type: "button",
        class: "btn primary full",
        onClick: function () { submitQuiz(false); }
      }, "Submit Quiz")
    ]);

    appEl.appendChild(el("div", { class: "quiz-layout" }, [sidebar, qCard]));
  }

  function updateProgressOnly() {
    var qs = state.questions;
    var answeredCount = qs.filter(function (item) { return isAnswered(item, state.answers[item.id]); }).length;
    var pct = qs.length > 0 ? Math.round((answeredCount / qs.length) * 100) : 0;
    var fill = appEl.querySelector(".progress-fill");
    if (fill) fill.style.width = pct + "%";
    var dots = appEl.querySelectorAll(".nav-dot");
    qs.forEach(function (item, idx) {
      if (!dots[idx]) return;
      if (isAnswered(item, state.answers[item.id])) dots[idx].classList.add("answered");
      else dots[idx].classList.remove("answered");
    });
    var counter = document.getElementById("nav-answered-count");
    if (counter) counter.textContent = answeredCount + " / " + qs.length + " answered";
  }

  function renderResults() {
    var results = state.results;
    var total = results.length;
    var correct = results.filter(function (r) { return r.isCorrect; }).length;
    var wrong = total - correct;
    var pct = total > 0 ? Math.round((state.score / total) * 100) : 0;

    var summaryCard = el("section", { class: "card stack" }, [
      el("div", { class: "header-row" }, [
        el("div", null, [
          el("p", { class: "eyebrow" }, "Quiz Result Report"),
          el("h1", null, DATA.title),
          el("div", { class: "meta-row" }, [
            el("span", { class: "pill" }, "Time taken: " + formatElapsed(state.elapsedSeconds) + (DATA.durationMinutes ? " / " + DATA.durationMinutes + "m" : "")),
            state.timedOut ? el("span", { class: "pill warn" }, "Time's up \u2014 auto-submitted") : null
          ])
        ]),
        el("div", { class: "score-box" }, [
          el("p", { class: "label" }, "Final Score"),
          el("p", { class: "value" }, state.score + " / " + total + " (" + pct + "%)")
        ])
      ]),
      el("div", { class: "stats-grid" }, [
        el("div", { class: "stat-card" }, [el("p", { class: "label" }, "Total Questions"), el("p", { class: "num" }, total)]),
        el("div", { class: "stat-card ok" }, [el("p", { class: "label" }, "Correct"), el("p", { class: "num" }, correct)]),
        el("div", { class: "stat-card bad" }, [el("p", { class: "label" }, "Wrong / Unanswered"), el("p", { class: "num" }, wrong)])
      ]),
      el("div", { class: "btn-row no-print", style: "border-top:1px solid var(--border);padding-top:1rem;justify-content:space-between;" }, [
        el("button", { type: "button", class: "btn primary", onClick: startQuiz }, "Retake Quiz"),
        el("button", { type: "button", class: "btn", onClick: function () { window.print(); } }, "Print / Save PDF")
      ])
    ]);

    var filtered = results.filter(function (r) {
      if (state.filter === "CORRECT") return r.isCorrect;
      if (state.filter === "WRONG") return !r.isCorrect;
      return true;
    });

    var tabs = el("div", { class: "btn-row no-print" }, [
      { key: "ALL", label: "All (" + total + ")" },
      { key: "CORRECT", label: "Correct (" + correct + ")" },
      { key: "WRONG", label: "Wrong (" + wrong + ")" }
    ].map(function (t) {
      return el("button", {
        type: "button",
        class: "btn sm" + (state.filter === t.key ? " active-tab" : ""),
        onClick: function () { state.filter = t.key; render(); }
      }, t.label);
    }));

    var breakdown = el("section", { class: "card stack" }, [
      el("div", { class: "header-row", style: "align-items:center;border-bottom:1px solid var(--border);padding-bottom:0.85rem;" }, [
        el("h2", null, "Question Breakdown"),
        tabs
      ])
    ]);

    if (filtered.length === 0) {
      breakdown.appendChild(el("p", { class: "soft", style: "text-align:center;padding:1.5rem 0;" }, "No questions in this filter."));
    } else {
      filtered.forEach(function (item) {
        var qNum = results.indexOf(item) + 1;
        var card = el("div", { class: "result-card stack " + (item.isCorrect ? "ok" : "bad"), style: "gap:0.7rem;" }, [
          el("div", { class: "header-row", style: "align-items:center;" }, [
            el("div", { class: "btn-row" }, [
              el("strong", null, "Question " + qNum),
              el("span", { class: "pill" }, item.topic + " \u00b7 " + (FORMAT_LABELS[item.type] || item.type))
            ]),
            el("span", { class: "pill " + (item.isCorrect ? "ok" : "bad") }, item.isCorrect ? "Correct (1/1)" : (item.answered ? "Wrong (0/1)" : "Unanswered (0/1)"))
          ]),
          renderPrompt(item.prompt),
          item.code ? renderCodeBlock(item.code, item.language) : null,
          item.diagramSvg ? renderDiagram(item.diagramSvg, item.diagramCaption) : null,
          item.imageUrl ? renderImage(item.imageUrl, item.imageCaption, false) : null,
          el("div", { class: "answer-grid" }, [
            el("div", { class: "answer-box" }, [
              el("p", { class: "k" }, "Your answer"),
              el("p", { class: "v", style: "color:" + (item.isCorrect ? "var(--ok-text)" : "var(--bad-text)") + ";" }, item.studentAnswer || "No answer provided"),
              item.studentAnswerImages.length > 0 ? el("div", null, item.studentAnswerImages.map(function (src, i) { return renderImage(src, "Your answer image " + (i + 1), true); })) : null
            ]),
            el("div", { class: "answer-box ok" }, [
              el("p", { class: "k", style: "color:var(--ok-text);" }, "Correct answer"),
              el("p", { class: "v", style: "color:var(--ok-text);" }, item.correctAnswer || "\u2014"),
              item.correctAnswerImages.length > 0 ? el("div", null, item.correctAnswerImages.map(function (src, i) { return renderImage(src, "Correct answer image " + (i + 1), true); })) : null
            ])
          ]),
          item.explanation ? el("div", { class: "explanation" }, [el("strong", null, "Explanation: "), item.explanation]) : null
        ]);
        breakdown.appendChild(card);
      });
    }

    appEl.appendChild(el("div", { class: "stack" }, [summaryCard, breakdown]));
  }

  function render() {
    appEl.innerHTML = "";
    if (state.error) appEl.appendChild(el("div", { class: "error-banner" }, state.error));
    if (state.stage === "instructions") renderInstructions();
    else if (state.stage === "active") renderActiveQuiz();
    else renderResults();
  }

  render();
})();
</script>
</body>
</html>`;
}
