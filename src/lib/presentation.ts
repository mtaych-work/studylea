/*
 * Change history
 * - 2026-12-14: Expanded the category theme palette and allowed category values to be either theme names or valid hex colors.
 *
 * Shared helpers for the card and lesson visuals. Pure functions, safe for client and server.
 */

const HEX_BY_NAME: Record<string, string> = {
  indigo: "#6366f1",
  purple: "#a855f7",
  violet: "#8b5cf6",
  emerald: "#10b981",
  green: "#22c55e",
  lime: "#84cc16",
  rose: "#f43f5e",
  red: "#ef4444",
  blue: "#3b82f6",
  sky: "#0ea5e9",
  cyan: "#06b6d4",
  fuchsia: "#d946ef",
  amber: "#f59e0b",
  yellow: "#eab308",
  pink: "#ec4899",
  teal: "#14b8a6",
  orange: "#f97316",
  slate: "#64748b",
};

/** Admin-selectable category themes, with stable names stored in the database. */
export const CATEGORY_THEME_OPTIONS = [
  ["indigo", "Indigo"],
  ["purple", "Purple"],
  ["violet", "Violet"],
  ["emerald", "Emerald"],
  ["green", "Green"],
  ["lime", "Lime"],
  ["teal", "Teal"],
  ["cyan", "Cyan"],
  ["sky", "Sky"],
  ["blue", "Blue"],
  ["rose", "Rose"],
  ["red", "Red"],
  ["pink", "Pink"],
  ["fuchsia", "Fuchsia"],
  ["amber", "Amber"],
  ["yellow", "Yellow"],
  ["orange", "Orange"],
  ["slate", "Slate"],
] as const;

/** Converts a stored category theme name or hex value into a usable CSS hex color. */
export function colorHex(name: string | null | undefined): string {
  const normalized = name?.trim().toLowerCase();
  if (normalized && /^#[0-9a-f]{6}$/i.test(normalized)) return normalized;
  return HEX_BY_NAME[normalized ?? ""] ?? HEX_BY_NAME.indigo;
}

/** Black or white text, whichever reads better on the given hex background. */
export function readableTextColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.6 ? "#0f172a" : "#ffffff";
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "your", "you", "from", "that", "this", "how",
  "why", "what", "are", "into", "about", "not", "can", "its", "their", "is",
  "of", "to", "in", "on", "a", "an", "or", "by", "at", "as", "be", "it", "when",
]);

/** Tags are derived from the category and the lesson title, so no extra stored data is needed. */
export function deriveTags(categoryName: string, lessonTitle: string): string[] {
  const categoryTag = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const words = lessonTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w));
  const keywords = Array.from(new Set(words)).slice(0, 2);
  return [categoryTag, ...keywords].filter(Boolean).slice(0, 3);
}

const MAX_SVG_LENGTH = 12000;

/**
 * Accepts only a single self-contained <svg> element. The SVG is shown through an <img> tag,
 * so scripts would not run anyway; these checks also keep the stored content tidy.
 */
export function isSafeSvg(source: string): boolean {
  const svg = source.trim();
  return (
    svg.length > 0 &&
    svg.length <= MAX_SVG_LENGTH &&
    /^<svg[\s>]/i.test(svg) &&
    /<\/svg>$/i.test(svg) &&
    !/<script|<foreignObject|<!DOCTYPE|<!ENTITY|javascript:|\son[a-z]+\s*=/i.test(svg)
  );
}

const SVG_LABEL_STOPWORDS = new Set(["about", "after", "before", "from", "into", "over", "that", "then", "this", "through", "under", "with"]);
/** Average glyph width in em for the sans-serif fonts used in generated diagrams. */
const SVG_TEXT_WIDTH_FACTOR = 0.55;
/** Cap height in em for the sans-serif fonts used in generated diagrams. */
const SVG_CAP_HEIGHT_FACTOR = 0.75;

/** Checks that start tags have well-formed, quoted attributes and that elements nest and close correctly, since browsers drop malformed SVG silently. */
export function svgMarkupIssue(svg: string): string | null {
  const wellFormedAttributes = /^\s*(?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?$/;
  const open: string[] = [];
  for (const tag of Array.from(svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g))) {
    const [text, closing, name, body] = tag;
    if (closing) {
      if (open.pop() !== name) return `the closing tag ${text} has no matching opening tag`;
      continue;
    }
    if (!wellFormedAttributes.test(body)) return `the tag ${text.slice(0, 40)} has malformed attributes (quote each value once, e.g. font-family="Segoe UI, Arial")`;
    if (!/\/\s*$/.test(body)) open.push(name);
  }
  return open.length ? `the <${open[open.length - 1]}> element is never closed` : null;
}

/** Sums the translate() offsets of the <g> groups enclosing a position, so labels and boxes are measured where they are drawn. */
function svgOffsetAt(svg: string, index: number): { x: number; y: number } {
  const offsets: Array<{ x: number; y: number }> = [];
  for (const tag of Array.from(svg.slice(0, index).matchAll(/<g\b[^>]*>|<\/g\s*>/gi))) {
    if (tag[0][1] === "/") {
      offsets.pop();
    } else if (!/\/\s*>$/.test(tag[0])) {
      const translate = tag[0].match(/translate\(\s*(-?[\d.]+)[ ,]*(-?[\d.]+)?\s*\)/i);
      offsets.push({ x: Number(translate?.[1] ?? 0), y: Number(translate?.[2] ?? 0) });
    }
  }
  return offsets.reduce((sum, offset) => ({ x: sum.x + offset.x, y: sum.y + offset.y }), { x: 0, y: 0 });
}

function svgRects(svg: string): Array<{ x: number; y: number; width: number; height: number }> {
  return Array.from(svg.matchAll(/<rect\b([^>]*)\/?\s*>/gi), (match) => {
    const attrs = match[1];
    const number = (name: string) => Number(attrs.match(new RegExp(`\\b${name}\\s*=\\s*['"]([\\d.-]+)`, "i"))?.[1]);
    const offset = svgOffsetAt(svg, match.index ?? 0);
    return { x: number("x") + offset.x, y: number("y") + offset.y, width: number("width"), height: number("height") };
  }).filter((rect) => Object.values(rect).every(Number.isFinite));
}

function rectContainingLabel(rects: ReturnType<typeof svgRects>, x: number, y: number, fontSize: number) {
  return rects
    .filter((rect) => x >= rect.x && x <= rect.x + rect.width && y - fontSize / 2 >= rect.y && y <= rect.y + rect.height)
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
}

/** Reject crowded generated labels before a diagram reaches a lesson. */
export function svgLayoutIssue(svg: string): string | null {
  const viewBox = svg.match(/\bviewBox\s*=\s*['"]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (!viewBox) return "the SVG needs a viewBox";
  const [, minXText, minYText, widthText, heightText] = viewBox;
  const minX = Number(minXText), minY = Number(minYText), maxX = minX + Number(widthText), maxY = minY + Number(heightText);
  if (/<rect\b[^>]*[^/]>/i.test(svg)) return "a <rect> has child elements, but rects cannot hold text; draw labels as separate <text> elements beside the box";
  const rects = svgRects(svg);
  const textNodes = Array.from(svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi));
  // A label wrapped over several <text> lines (same x, stacked closely) counts as one label.
  const labelCount = textNodes.filter((node, index) => !textNodes.slice(0, index).some((earlier) => {
    const a = svgOffsetAt(svg, earlier.index ?? 0), b = svgOffsetAt(svg, node.index ?? 0);
    const ax = attributeNumber(earlier[1], "x") + a.x, bx = attributeNumber(node[1], "x") + b.x;
    const ay = attributeNumber(earlier[1], "y") + a.y, by = attributeNumber(node[1], "y") + b.y;
    return ax === bx && Math.abs(ay - by) < 2.5 * Math.max(9, attributeNumber(node[1], "font-size") || 12);
  })).length;
  if (labelCount < 1 || labelCount > 8) return `it has ${labelCount} text labels, but 1–8 are allowed`;
  const textBounds: TextBounds[] = [];
  for (const node of textNodes) {
    const bounds = textNodeBounds(svg, node);
    if (!bounds) return "every text label needs explicit numeric x and y";
    const { x, y, fontSize, label, left, right, top, bottom } = bounds;
    if (left < minX + 4 || right > maxX - 4 || top < minY + 4 || bottom > maxY - 4) return `label "${label}" is too close to the viewBox edge`;
    const containingRect = rectContainingLabel(rects, x, y, fontSize);
    if (containingRect && (left < containingRect.x + 2 || right > containingRect.x + containingRect.width - 2 || top < containingRect.y + 2 || bottom > containingRect.y + containingRect.height - 2)) return `label "${label}" is too close to its box border`;
    textBounds.push(bounds);
  }
  for (let i = 0; i < textBounds.length; i++) for (let j = i + 1; j < textBounds.length; j++) {
    if (boxesOverlap(textBounds[i], textBounds[j])) return "labels overlap each other";
  }
  return null;
}

type TextBounds = { x: number; y: number; fontSize: number; label: string; left: number; right: number; top: number; bottom: number };

function attributeNumber(attributes: string, name: string): number {
  return Number(attributes.match(new RegExp(`\\b${name}\\s*=\\s*['"](-?[\\d.]+)`, "i"))?.[1]);
}

/** Estimated box of one <text> element in viewBox coordinates, or null when its x or y is not numeric. */
function textNodeBounds(svg: string, node: RegExpMatchArray): TextBounds | null {
  const [, attributes, content] = node;
  const offset = svgOffsetAt(svg, node.index ?? 0);
  const x = Number(attributes.match(/\bx\s*=\s*['"](-?[\d.]+)/i)?.[1]) + offset.x;
  const y = Number(attributes.match(/\by\s*=\s*['"](-?[\d.]+)/i)?.[1]) + offset.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const fontSize = Math.min(32, Math.max(9, Number(attributes.match(/\bfont-size\s*=\s*['"]([\d.]+)/i)?.[1] ?? 12)));
  const tspanMatches = Array.from(content.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/gi));
  const tspans = tspanMatches.map((match) => match[2]);
  const firstLineShift = Number(tspanMatches[0]?.[1].match(/\bdy\s*=\s*['"](-?[\d.]+)em/i)?.[1] ?? 0);
  const baseline = y + firstLineShift * fontSize;
  const lines = (tspans.length ? tspans : [content])
    .map((line) => line.replace(/<[^>]*>/g, "").replace(/&(?:amp|lt|gt|quot|apos);/g, "x").trim())
    .filter(Boolean);
  const lineWidths = lines.map((line) => Math.max(fontSize, line.length * fontSize * SVG_TEXT_WIDTH_FACTOR));
  const widest = Math.max(...lineWidths);
  const anchor = attributes.match(/\btext-anchor\s*=\s*['"](middle|end|start)['"]/i)?.[1]?.toLowerCase() ?? "start";
  const left = anchor === "middle" ? x - widest / 2 : anchor === "end" ? x - widest : x;
  const right = left + widest;
  const top = baseline - fontSize * SVG_CAP_HEIGHT_FACTOR;
  const bottom = baseline + Math.max(0, lines.length - 1) * fontSize * 1.2 + fontSize * 0.25;
  return { x, y, fontSize, label: (lines[0] ?? "").slice(0, 30), left, right, top, bottom };
}

function boxesOverlap(a: TextBounds, b: TextBounds): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Drops tooltip children from rects and self-closes empty rects, so a rect that only carries a <title> is not rejected as a container of text. */
function normalizeRectChildren(svg: string): string {
  return svg
    .replace(/<rect\b([^>]*?)>\s*<title\b[^>]*?(?:\/>|>[\s\S]*?<\/title>)\s*<\/rect>/gi, "<rect$1/>")
    .replace(/<rect\b([^>]*?)>\s*<\/rect>/gi, "<rect$1/>");
}

/** Centres a label inside the box that holds its anchor point when it sits too close to that box's edge, so a fixable box does not need a model retry. Stacked lines split across <text> elements move together as one block. */
function centerLabelsInBoxes(svg: string): string {
  const rects = svgRects(svg);
  const nodes = Array.from(svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi));
  const bounds = nodes.map((node) => (/<tspan\b/i.test(node[2]) ? null : textNodeBounds(svg, node)));
  const handled = new Set<number>();
  const moves = new Map<number, { x: number; y: number }>();
  nodes.forEach((node, i) => {
    const first = bounds[i];
    if (!first || handled.has(i)) return;
    const box = rectContainingLabel(rects, first.x, first.y, first.fontSize);
    if (!box) return;
    const group = nodes.map((_, j) => j).filter((j) => {
      const other = bounds[j];
      return other && !handled.has(j) && other.x === first.x && rectContainingLabel(rects, other.x, other.y, other.fontSize) === box;
    });
    group.forEach((j) => handled.add(j));
    const members = group.map((j) => bounds[j]!);
    const top = Math.min(...members.map((m) => m.top));
    const bottom = Math.max(...members.map((m) => m.bottom));
    const inside = members.every((m) => m.left >= box.x + 2 && m.right <= box.x + box.width - 2) && top >= box.y + 2 && bottom <= box.y + box.height - 2;
    if (inside) return;
    const deltaY = box.y + box.height / 2 - (top + bottom) / 2;
    group.forEach((j) => {
      const m = bounds[j]!;
      moves.set(j, { x: box.x + box.width / 2, y: m.y + deltaY });
    });
  });
  let result = svg;
  // Rewrite from the end so earlier match positions stay valid.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const move = moves.get(i);
    if (!move) continue;
    const node = nodes[i];
    const offset = svgOffsetAt(svg, node.index ?? 0);
    const cx = Math.round((move.x - offset.x) * 10) / 10;
    const cy = Math.round((move.y - offset.y) * 10) / 10;
    const attributes = `${node[1]
      .replace(/\s*\btext-anchor\s*=\s*['"][^'"]*['"]/i, "")
      .replace(/(\bx\s*=\s*['"])-?[\d.]+/i, `$1${cx}`)
      .replace(/(\by\s*=\s*['"])-?[\d.]+/i, `$1${cy}`)} text-anchor="middle"`;
    const start = node.index ?? 0;
    result = `${result.slice(0, start)}<text${attributes}>${node[2]}</text>${result.slice(start + node[0].length)}`;
  }
  return result;
}

/** Moves overlapping labels up or down by about one line, staying inside the viewBox and clear of other labels, so a fixable layout does not need a model retry. */
function separateOverlappingLabels(svg: string): string {
  const viewBox = svg.match(/\bviewBox\s*=\s*['"]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (!viewBox) return svg;
  const minY = Number(viewBox[2]), maxY = minY + Number(viewBox[4]);
  const nodes = Array.from(svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi));
  const boxes = nodes.map((node) => textNodeBounds(svg, node));
  const shifts = nodes.map(() => 0);
  const moved = (box: TextBounds, delta: number): TextBounds => ({ ...box, top: box.top + delta, bottom: box.bottom + delta });
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (!box || !boxes.some((other, j) => j !== i && other && boxesOverlap(box, other))) continue;
    const step = box.fontSize * 1.5;
    const clear = (delta: number) => {
      const candidate = moved(box, delta);
      return candidate.top >= minY + 4 && candidate.bottom <= maxY - 4 &&
        !boxes.some((other, j) => j !== i && other && boxesOverlap(candidate, other));
    };
    const delta = [step, -step, 2 * step, -2 * step].find(clear);
    if (delta === undefined) continue;
    shifts[i] = delta;
    boxes[i] = moved(box, delta);
  }
  let result = svg;
  // Rewrite from the end so earlier match positions stay valid.
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (!shifts[i]) continue;
    const node = nodes[i];
    const attributes = node[1].replace(/(\by\s*=\s*['"])(-?[\d.]+)/i, (_match, prefix: string, value: string) => `${prefix}${Math.round((Number(value) + shifts[i]) * 10) / 10}`);
    const start = node.index ?? 0;
    result = `${result.slice(0, start)}<text${attributes}>${node[2]}</text>${result.slice(start + node[0].length)}`;
  }
  return result;
}

/** Require an opaque background behind the whole viewBox and an explicit colour on every label, so text stays readable in both themes. */
export function svgReadabilityIssue(svg: string): string | null {
  const viewBox = svg.match(/\bviewBox\s*=\s*['"]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (!viewBox) return "the SVG needs a viewBox";
  const [, minX, minY, width, height] = viewBox.map(Number);
  const covers = Array.from(svg.matchAll(/<rect\b([^>]*)\/?\s*>/gi), (match) => match[1]).some((attrs) => {
    const number = (name: string, fallback: number) => {
      const raw = attrs.match(new RegExp(`\\b${name}\\s*=\\s*['"]([^'"]+)`, "i"))?.[1];
      if (raw === undefined) return fallback;
      return raw.trim().endsWith("%") ? NaN : Number(raw);
    };
    const fill = attrs.match(/\bfill\s*=\s*['"]([^'"]*)/i)?.[1]?.trim().toLowerCase() ?? "";
    const opacity = Number(attrs.match(/\bfill-opacity\s*=\s*['"]([\d.]+)/i)?.[1] ?? 1);
    const rectWidth = attrs.match(/\bwidth\s*=\s*['"]100%/i) ? width : number("width", NaN);
    const rectHeight = attrs.match(/\bheight\s*=\s*['"]100%/i) ? height : number("height", NaN);
    return fill !== "" && fill !== "none" && opacity >= 0.9 &&
      number("x", 0) <= minX && number("y", 0) <= minY &&
      rectWidth >= width && rectHeight >= height;
  });
  if (!covers) return "the SVG needs an opaque background rect covering the whole viewBox";
  const unfilledText = Array.from(svg.matchAll(/<text\b([^>]*)>/gi), (match) => match[1]).some((attrs) => !/\bfill\s*=\s*['"][^'"]+['"]/i.test(attrs));
  if (unfilledText) return "every text label needs an explicit fill colour";
  return null;
}

/** Recolours a pure-white background rect at the origin to the muted visual background, so generated visuals match the header style. */
function mutePureWhiteBackground(svg: string): string {
  let recoloured = false;
  return svg.replace(/<rect\b[^>]*>/gi, (rect) => {
    if (recoloured) return rect;
    const atOrigin = !/\bx\s*=\s*['"](?!0['"])/i.test(rect) && !/\by\s*=\s*['"](?!0['"])/i.test(rect);
    const whiteFill = /\bfill\s*=\s*['"](?:#fff(?:fff)?|white)['"]/i;
    if (!atOrigin || !whiteFill.test(rect)) return rect;
    recoloured = true;
    return rect.replace(whiteFill, `fill="${visualBackground}"`);
  });
}

/** Adds a rounded, muted background rect and a readable font and text fill when the model omits them, so readability is not lost to a missing style. */
export function repairVisualSvg(svg: string): string {
  const trimmed = svg.trim();
  const open = trimmed.match(/<svg\b[^>]*>/i)?.[0];
  if (!open) return trimmed;
  let result = normalizeRectChildren(mutePureWhiteBackground(trimmed));
  const viewBox = open.match(/\bviewBox\s*=\s*['"]([^'"]+)['"]/i)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (viewBox?.length === 4 && svgReadabilityIssue(result)?.includes("background rect")) {
    const [x, y, width, height] = viewBox;
    result = result.replace(open, `${open}<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="20" fill="${visualBackground}"/>`);
  }
  return separateOverlappingLabels(centerLabelsInBoxes(fitSvgLabels(result, viewBox?.[2] ?? 320)))
    .replace(/<text\b(?![^>]*\bfill\s*=)([^>]*?)(\/?)>/gi, `<text$1 fill="${visualLabelFill}"$2>`)
    .replace(/<text\b(?![^>]*\bfont-family\s*=)([^>]*?)(\/?)>/gi, `<text$1 font-family="${diagramFontFamily}"$2>`);
}

/** Clamps label font sizes to 9–32, shrinks labels too wide for the viewBox or their box, and wraps long single-line labels onto centred extra lines. */
function fitSvgLabels(svg: string, viewBoxWidth: number): string {
  const rects = svgRects(svg);
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi, (_match, attributes: string, content: string) => {
    const x = attributes.match(/\bx\s*=\s*['"](-?[\d.]+)/i)?.[1];
    const y = Number(attributes.match(/\by\s*=\s*['"](-?[\d.]+)/i)?.[1]);
    const text = content.replace(/<[^>]*>/g, "").trim();
    const wrap = Boolean(x) && !/<tspan\b/i.test(content) && (text.length > 30 || text.split(/\s+/).length > 5);
    const lines = wrap ? wrapLabelWords(text, 30, 5) : [text];
    const longest = Math.max(...lines.map((line) => line.length), 1);
    const requested = Number(attributes.match(/\bfont-size\s*=\s*['"]([\d.]+)/i)?.[1] ?? 12);
    const fitWidth = Math.floor(((viewBoxWidth - 16) / (longest * SVG_TEXT_WIDTH_FACTOR)) * 10) / 10;
    const box = x && Number.isFinite(y) ? rectContainingLabel(rects, Number(x), y, requested) : undefined;
    const boxWidth = box ? Math.floor(((box.width - 8) / (longest * SVG_TEXT_WIDTH_FACTOR)) * 10) / 10 : Infinity;
    const fontSize = Math.min(32, Math.max(9, Math.min(requested, fitWidth, boxWidth)));
    const sized = /\bfont-size\s*=/i.test(attributes)
      ? attributes.replace(/(\bfont-size\s*=\s*['"])[\d.]+/i, (_m, prefix: string) => `${prefix}${fontSize}`)
      : `${attributes} font-size="${fontSize}"`;
    if (!wrap) return `<text${sized}>${content}</text>`;
    const tspans = lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? `${((1 - lines.length) * 0.6).toFixed(2)}em` : "1.2em"}">${line}</tspan>`).join("");
    return `<text${sized}>${tspans}</text>`;
  });
}

function wrapLabelWords(text: string, maxLength: number, maxWords: number): string[] {
  const lines: string[] = [];
  let line: string[] = [];
  for (const word of text.split(/\s+/)) {
    const candidate = [...line, word].join(" ");
    if (line.length && (candidate.length > maxLength || line.length >= maxWords)) {
      lines.push(line.join(" "));
      line = [];
    }
    line.push(word.length > maxLength ? word.slice(0, maxLength) : word);
  }
  if (line.length) lines.push(line.join(" "));
  return lines;
}

export function hasReadableSvgText(svg: string): boolean {
  return svgLayoutIssue(svg) === null && svgReadabilityIssue(svg) === null;
}

/** Require a generated SVG to have labels that connect it to the lesson text. */
export function isSafeHeaderSvg(svg: string): boolean {
  return isSafeSvg(svg) && !/<image\b|<use\b|\bhref\s*=|url\s*\(\s*['"]?(?!#)|<text\b/i.test(svg) && /\bviewBox\s*=/i.test(svg);
}

/** Picks the explore-card art: the in-body visual, else the hero header, else null (the card falls back to built-in art). */
export function lessonCardArt(contents: { type: string; content: string }[]): string | null {
  const visual = contents.find((item) => item.type === "visual" && isSafeSvg(item.content) && hasReadableSvgText(item.content))?.content;
  if (visual) return visual;
  return contents.find((item) => item.type === "header" && isSafeHeaderSvg(item.content))?.content ?? null;
}

export function svgRelevanceScore(svg: string, teachingText: string): number {
  if (!hasReadableSvgText(svg)) return 0;
  const labels = Array.from(svg.matchAll(/<(?:text|title)\b[^>]*>([\s\S]*?)<\/(?:text|title)>/gi), (match) => match[1])
    .join(" ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  const labelWords = new Set(labels.toLowerCase().match(/[a-z0-9]{4,}/g)?.filter((word) => !SVG_LABEL_STOPWORDS.has(word)) ?? []);
  if (labelWords.size < 1) return 0;
  const contentWords = new Set(teachingText.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
  let matches = 0;
  for (const word of Array.from(labelWords)) if (contentWords.has(word)) matches += 1;
  return matches;
}

/** Matches references that leave the SVG: images, <use>, href attributes, and url() values other than local #fragments such as marker-end="url(#arrow)". */
export const EXTERNAL_SVG_REFERENCE = /<image\b|<use\b|\bhref\s*=|url\s*\(\s*(?!['"]?#)/i;

/** Explains why a generated SVG cannot be shown beside the lesson text, or returns null when it is acceptable. Relevance is skipped when an admin prompt sets its own rules. */
export function visualRejectionReason(svg: string, teachingText: string, options: { requireRelevance?: boolean } = {}): string | null {
  if (!isSafeSvg(svg) || EXTERNAL_SVG_REFERENCE.test(svg)) return "visualSvg must be a safe, self-contained SVG with no scripts, <image>, <use>, href, or external url() references (local url(#id) markers are allowed)";
  const markup = svgMarkupIssue(svg);
  if (markup) return `visualSvg is not valid SVG markup (${markup})`;
  const readability = svgReadabilityIssue(svg);
  if (readability) return `visualSvg is not readable (${readability}); add a solid light background rect covering the viewBox and set fill on every text label`;
  const layout = svgLayoutIssue(svg);
  if (layout) return `visualSvg labels do not fit (${layout}); use 1–8 short labels inside the viewBox and their boxes with padding and no overlaps`;
  if (options.requireRelevance !== false && svgRelevanceScore(svg, teachingText) < 1) return "visualSvg needs at least one label that also appears in the lesson text";
  return null;
}

/** Removes internal header-frame rounding and forces stored/generated headers to fill their container. */
export function normalizeHeaderSvg(svg: string): string {
  let normalized = svg.trim();
  if (!/^<svg[\s>]/i.test(normalized) || !/<\/svg>$/i.test(normalized)) return svg;
  normalized = normalized
    .replace(/<svg([^>]*)>/i, (tag) => /preserveAspectRatio\s*=/.test(tag) ? tag : tag.replace(/>$/, " preserveAspectRatio=\"none\">"))
    .replace(/<rect\b([^>]*)>/gi, (tag, attributes: string) => {
      if (!/\bwidth\s*=\s*['"]320['"]/i.test(attributes) || !/\bheight\s*=\s*['"]180['"]/i.test(attributes)) return tag;
      return `<rect${attributes.replace(/\s+\brx\s*=\s*['"][^'"]*['"]/gi, "").replace(/\s+\bry\s*=\s*['"][^'"]*['"]/gi, "")}>`;
    });
  return normalized;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalizeHeaderSvg(svg))}`;
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character] ?? character);
}

function svgLines(value: string, maxLength: number): string[] {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let index = 0;
  while (index < words.length && lines.length < 2) {
    let line = "";
    while (index < words.length) {
      const word = words[index];
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxLength && line) break;
      line = word.length > maxLength ? `${word.slice(0, maxLength - 1)}…` : next;
      index += 1;
      if (line.endsWith("…")) break;
    }
    if (line) lines.push(line);
    if (index < words.length && lines.length === 2) {
      const remainingWords = lines[1].split(/\s+/);
      while (remainingWords.length > 1 && remainingWords.join(" ").length > maxLength - 1) remainingWords.pop();
      const last = remainingWords.join(" ");
      lines[1] = `${last.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
    }
  }
  return lines;
}

export const diagramFontFamily = "'Segoe UI', system-ui, Arial, sans-serif";

/** Soft muted background shared by generated content illustrations and their prompts. */
export const visualBackground = "#1f2b40";
export const visualBoxFill = "#2b3a52";
export const visualLabelFill = "#f1f7f5";

/** Build an inline diagram only when the lesson text signals a visual relationship. */
export function lessonSupportingDiagram(teachingText: string[], colorName: string | null | undefined): string | null {
  const color = colorHex(colorName);
  const fullText = teachingText.join(" ");
  const sentences = teachingText.flatMap((text) => text.split(/(?<=[.!?])\s+|\n+/)).map((text) => text.trim()).filter(Boolean);
  const labels = sentences.slice(0, 3).map((text) => text.replace(/\s+/g, " ").trim()).map((text) => text.length > 90 ? `${text.slice(0, 87).trimEnd()}…` : text);

  if (/\b(?:bottleneck|throughput constraint|constrained resource)\b/i.test(fullText)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 232" role="img"><defs><linearGradient id="pipebg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}" stop-opacity=".14"/><stop offset="1" stop-color="${color}" stop-opacity=".035"/></linearGradient></defs><rect width="360" height="232" rx="22" fill="url(#pipebg)"/><text x="180" y="34" text-anchor="middle" font-family="${diagramFontFamily}" font-size="10" font-weight="700" letter-spacing="1" fill="${color}">SYSTEM THROUGHPUT</text><text x="67" y="69" text-anchor="middle" font-family="${diagramFontFamily}" font-size="9" font-weight="700" fill="#49615b">UPSTREAM</text><text x="180" y="69" text-anchor="middle" font-family="${diagramFontFamily}" font-size="9" font-weight="700" fill="${color}">BOTTLENECK</text><text x="293" y="69" text-anchor="middle" font-family="${diagramFontFamily}" font-size="9" font-weight="700" fill="#49615b">DOWNSTREAM</text><path d="M23 120h314" stroke="${color}" stroke-opacity=".22" stroke-width="25" stroke-linecap="round"/><rect x="27" y="92" width="81" height="56" rx="13" fill="#fff" stroke="${color}" stroke-opacity=".3" stroke-width="2"/><rect x="140" y="103" width="80" height="34" rx="12" fill="${color}"/><rect x="253" y="92" width="81" height="56" rx="13" fill="#fff" stroke="${color}" stroke-opacity=".3" stroke-width="2"/><g fill="${color}"><circle cx="45" cy="120" r="5"/><circle cx="63" cy="120" r="5"/><circle cx="81" cy="120" r="5"/><circle cx="99" cy="120" r="5"/><circle cx="151" cy="120" r="4"/><circle cx="164" cy="120" r="4"/><circle cx="177" cy="120" r="4"/><circle cx="190" cy="120" r="4"/><circle cx="203" cy="120" r="4"/><circle cx="267" cy="120" r="5"/><circle cx="289" cy="120" r="5"/><circle cx="311" cy="120" r="5"/></g><path d="m112 112 8 8-8 8m128-16 8 8-8 8" fill="none" stroke="#49615b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="180" y="176" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" fill="#243b37">The narrowest stage caps total output</text><text x="180" y="196" text-anchor="middle" font-family="${diagramFontFamily}" font-size="10" fill="#49615b">Extra capacity elsewhere cannot raise throughput</text></svg>`;
  }
  const orderedSteps = teachingText.flatMap((text) => text.split(/\n+/)).filter((line) => /^\s*(?:\d+[.)]|step\s+\d+[:.)-]?)/i.test(line));
  const sequenceParts = sentences.flatMap((sentence) => sentence.split(/(?=\b(?:first(?:ly)?|then|next|finally|after that|once you|before you)\b)/i));
  const markedSteps = sequenceParts.filter((part) => /^\s*(?:first(?:ly)?|then|next|finally|after that|once you|before you)\b/i.test(part));
  const steps = (orderedSteps.length >= 2 ? orderedSteps : markedSteps.length >= 2 ? markedSteps : [])
    .slice(0, 4)
    .map((step) => step.replace(/^\s*(?:(?:\d+[.)]|step\s+\d+[:.)-]?)\s*|(?:first(?:ly)?|then|next|finally|after that|once you|before you)\s*[:,—-]?\s*)/i, "").replace(/[.!?]+$/, "").trim());

  if (steps.length >= 2) {
    const height = 78 + steps.length * 66;
    const stepCards = steps.map((step, index) => {
      const y = 62 + index * 66;
      const lines = svgLines(step, 30).map((line, lineIndex) => `<tspan x="82" dy="${lineIndex ? 15 : 0}">${escapeXml(line)}</tspan>`).join("");
      const connector = index < steps.length - 1 ? `<path d="M180 ${y + 51}v12m-5-5 5 5 5-5" fill="none" stroke="${color}" stroke-opacity=".65" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : "";
      return `<g><rect x="34" y="${y}" width="292" height="52" rx="15" fill="#fff" stroke="${color}" stroke-opacity=".24" stroke-width="2"/><circle cx="59" cy="${y + 26}" r="13" fill="${color}"/><text x="59" y="${y + 30}" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" fill="#fff">${index + 1}</text><text x="82" y="${y + (lines.includes("dy=\"15\"") ? 22 : 30)}" font-family="${diagramFontFamily}" font-size="11" font-weight="600" fill="#243b37">${lines}</text></g>${connector}`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 ${height}" role="img"><defs><linearGradient id="flowbg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}" stop-opacity=".14"/><stop offset="1" stop-color="${color}" stop-opacity=".035"/></linearGradient></defs><rect width="360" height="${height}" rx="22" fill="url(#flowbg)"/><text x="180" y="36" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" letter-spacing="1.3" fill="${color}">HOW IT WORKS</text>${stepCards}</svg>`;
  }

  const comparison = fullText.match(/(?:^|[.!?]\s*)(.{1,100}?)\s+(?:whereas|compared with|in contrast to|rather than|versus|vs\.?)\s+(.{1,100}?)(?=[.!?]|$)/i);
  if (comparison) {
    const sides = [comparison[1].trim(), comparison[2].trim()];
    const blocks = sides.map((side, index) => {
      const x = index ? 188 : 18;
      const sideLines = svgLines(side, 20).map((line, lineIndex) => `<tspan x="${x + 77}" dy="${lineIndex ? 15 : 0}">${escapeXml(line)}</tspan>`).join("");
      return `<rect x="${x}" y="88" width="154" height="144" rx="18" fill="#fff" stroke="${color}" stroke-opacity=".26" stroke-width="2"/><text x="${x + 77}" y="116" text-anchor="middle" font-family="${diagramFontFamily}" font-size="10" font-weight="700" letter-spacing="1" fill="${color}">OPTION ${index + 1}</text><text x="${x + 77}" y="154" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="600" fill="#243b37">${sideLines}</text>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 252" role="img"><rect width="360" height="252" rx="22" fill="${color}" fill-opacity=".08"/><text x="180" y="40" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" letter-spacing="1.3" fill="${color}">COMPARE THE IDEAS</text>${blocks}<circle cx="180" cy="68" r="13" fill="${color}"/><text x="180" y="72" text-anchor="middle" font-family="${diagramFontFamily}" font-size="9" font-weight="700" fill="#fff">VS</text></svg>`;
  }

  const percentages = fullText.matchAll(/(\d{1,3})%\s*(?:for\s+)?([a-z][a-z\s-]{0,24}?)(?=[(,.;)]|\s+and\s+\d{1,3}%|$)/gi);
  const portions = Array.from(percentages, (match) => ({ value: Number(match[1]), label: match[2].trim() })).filter((item) => item.value > 0 && item.value <= 100 && item.label);
  if (portions.length >= 2 && portions.length <= 5 && portions.reduce((sum, item) => sum + item.value, 0) === 100) {
    const rows = portions.map((portion, index) => {
      const y = 83 + index * 47;
      const normalizedLabel = portion.label.replace(/\s+/g, " ").trim();
      const label = escapeXml(normalizedLabel.length > 20 ? `${normalizedLabel.slice(0, 19).trimEnd()}…` : normalizedLabel);
      return `<text x="34" y="${y}" font-family="${diagramFontFamily}" font-size="11" font-weight="600" fill="#243b37">${label} · ${portion.value}%</text><rect x="34" y="${y + 9}" width="292" height="14" rx="7" fill="${color}" fill-opacity=".12"/><rect x="34" y="${y + 9}" width="${292 * portion.value / 100}" height="14" rx="7" fill="${color}" fill-opacity="${0.5 + index * 0.1}"/>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 ${104 + portions.length * 47}" role="img"><rect width="360" height="${104 + portions.length * 47}" rx="22" fill="${color}" fill-opacity=".08"/><text x="34" y="47" font-family="${diagramFontFamily}" font-size="11" font-weight="700" letter-spacing="1.2" fill="${color}">HOW THE WHOLE IS DIVIDED</text>${rows}</svg>`;
  }

  if (/\b(?:cycle|feedback loop|loops? back|repeats in a cycle)\b/i.test(fullText) && labels.length >= 3) {
    const nodes = labels.map((label, index) => {
      const y = 67 + index * 68;
      const nodeLines = svgLines(label, 36).map((line, lineIndex) => `<tspan x="178" dy="${lineIndex ? 14 : 0}">${escapeXml(line)}</tspan>`).join("");
      const arrow = index < labels.length - 1 ? `<path d="M180 ${y + 49}v13m-5-5 5 5 5-5" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : "";
      return `<rect x="38" y="${y}" width="284" height="50" rx="15" fill="#fff" stroke="${color}" stroke-opacity=".25" stroke-width="2"/><text x="180" y="${y + 29}" text-anchor="middle" font-family="${diagramFontFamily}" font-size="10" font-weight="600" fill="#243b37">${nodeLines}</text>${arrow}`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 290" role="img"><rect width="360" height="290" rx="22" fill="${color}" fill-opacity=".08"/><text x="180" y="38" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" letter-spacing="1.3" fill="${color}">A REPEATING CYCLE</text>${nodes}<path d="M322 232h17V91h-15m5-5-5 5 5 5" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  return null;
}

/** A simple lesson-level concept map, separate from diagrams embedded in the body. */
export function lessonConceptMap(title: string, teachingText: string[], colorName: string | null | undefined): string {
  const color = colorHex(colorName);
  const labels = teachingText.flatMap((text) => text.split(/(?<=[.!?])\s+|\n+/)).map((text) => text.trim()).filter(Boolean).slice(0, 3);
  const concepts = labels.length ? labels : ["Understand the idea", "Connect it to an example", "Apply what you learned"];
  const titleLines = svgLines(title, 29).map((line, lineIndex) => `<tspan x="320" dy="${lineIndex ? 16 : 0}">${escapeXml(line)}</tspan>`).join("");
  const cards = concepts.map((label, index) => {
    const x = 22 + index * 202;
    const labelLines = svgLines(label, 25).map((line, lineIndex) => `<tspan x="${x + 94}" dy="${lineIndex ? 15 : 0}">${escapeXml(line)}</tspan>`).join("");
    return `<g><path d="M320 110 C320 140 ${x + 94} 132 ${x + 94} 158" fill="none" stroke="${color}" stroke-opacity=".38" stroke-width="3"/><rect x="${x}" y="158" width="188" height="98" rx="18" fill="#fff" stroke="${color}" stroke-opacity=".22" stroke-width="2"/><circle cx="${x + 22}" cy="181" r="11" fill="${color}" fill-opacity=".14"/><text x="${x + 22}" y="185" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="700" fill="${color}">${index + 1}</text><text x="${x + 94}" y="213" text-anchor="middle" font-family="${diagramFontFamily}" font-size="11" font-weight="600" fill="#243b37">${labelLines}</text></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" role="img"><defs><linearGradient id="mapbg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${color}" stop-opacity=".14"/><stop offset="1" stop-color="${color}" stop-opacity=".035"/></linearGradient></defs><rect width="640" height="280" rx="24" fill="url(#mapbg)"/>${cards}<rect x="180" y="28" width="280" height="82" rx="22" fill="${color}"/><text x="320" y="54" text-anchor="middle" font-family="${diagramFontFamily}" font-size="10" font-weight="700" letter-spacing="1.2" fill="#fff" fill-opacity=".8">THE CORE IDEA</text><text x="320" y="78" text-anchor="middle" font-family="${diagramFontFamily}" font-size="14" font-weight="700" fill="#fff">${titleLines}</text></svg>`;
}

/** Built-in editorial illustrations used when the LLM did not supply a diagram. */
export const BUILTIN_ILLUSTRATION_COUNT = 6;

export function builtinIllustration(seed: string, colorName: string | null | undefined, choice?: number): string {
  const c = colorHex(colorName);
  const variant = choice ?? Array.from(seed).reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7) % BUILTIN_ILLUSTRATION_COUNT;

  if (variant === 0) {
    // A connected idea map.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity=".04"/></linearGradient><linearGradient id="tile" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".62"/></linearGradient><filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.8"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#102a28" flood-opacity=".16"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="274" cy="31" r="47" fill="${c}" fill-opacity=".08"/><circle cx="36" cy="153" r="34" fill="#fff" fill-opacity=".46"/>
<path d="M79 94 C115 53 133 53 160 90 S207 126 244 83" fill="none" stroke="${c}" stroke-opacity=".3" stroke-width="3" stroke-dasharray="4 7"/>
<g filter="url(#shadow)"><rect x="44" y="68" width="66" height="54" rx="18" fill="#fff"/><rect x="127" y="48" width="66" height="72" rx="20" fill="url(#tile)"/><rect x="210" y="68" width="66" height="54" rx="18" fill="#fff"/></g>
<g fill="${c}"><circle cx="77" cy="88" r="8"/><path d="M62 107c3-10 27-10 30 0v4H62z"/><circle cx="243" cy="88" r="8"/><path d="M228 107c3-10 27-10 30 0v4h-30z"/></g><path d="m160 70 5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#fff"/>
<circle cx="117" cy="46" r="3" fill="${c}"/><circle cx="201" cy="136" r="4" fill="${c}" fill-opacity=".55"/><path d="M272 48v12m-6-6h12" stroke="${c}" stroke-linecap="round" stroke-width="2" stroke-opacity=".6"/>
</svg>`;
  }

  if (variant === 1) {
    // A layered landscape of knowledge.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".19"/><stop offset="1" stop-color="${c}" stop-opacity=".035"/></linearGradient><linearGradient id="page" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".72"/></linearGradient><filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.8"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#102a28" flood-opacity=".14"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="45" cy="38" r="34" fill="#fff" fill-opacity=".38"/><circle cx="281" cy="146" r="51" fill="${c}" fill-opacity=".08"/>
<g filter="url(#shadow)"><rect x="80" y="32" width="160" height="116" rx="20" fill="${c}" fill-opacity=".33" transform="rotate(-8 160 90)"/><rect x="91" y="36" width="156" height="112" rx="20" fill="url(#page)" transform="rotate(5 169 92)"/><rect x="86" y="37" width="156" height="112" rx="20" fill="#fff"/></g>
<rect x="105" y="55" width="36" height="35" rx="11" fill="${c}" fill-opacity=".15"/><path d="m114 74 7-8 7 8v8h-14z" fill="${c}"/><path d="M154 61h67M154 72h51" stroke="${c}" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/><path d="M106 105h116M106 117h91M106 129h101" stroke="${c}" stroke-opacity=".19" stroke-width="5" stroke-linecap="round"/>
<circle cx="257" cy="43" r="11" fill="${c}"/><path d="m252 43 4 4 7-8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M61 126v12m-6-6h12" stroke="${c}" stroke-linecap="round" stroke-width="2" stroke-opacity=".6"/>
</svg>`;
  }

  if (variant === 2) {
    // A glowing idea in orbit.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><radialGradient id="bg"><stop stop-color="${c}" stop-opacity=".19"/><stop offset="1" stop-color="${c}" stop-opacity=".035"/></radialGradient><linearGradient id="bulb" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff4c4"/><stop offset="1" stop-color="#ffd58a"/></linearGradient><filter id="glow" x="-.8" y="-.8" width="2.6" height="2.6"><feGaussianBlur stdDeviation="12"/></filter><filter id="shadow" x="-.5" y="-.4" width="2" height="2"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#102a28" flood-opacity=".18"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="160" cy="83" r="67" fill="${c}" fill-opacity=".13" filter="url(#glow)"/><ellipse cx="160" cy="91" rx="88" ry="62" fill="none" stroke="${c}" stroke-opacity=".2" stroke-width="2" transform="rotate(-18 160 91)"/><ellipse cx="160" cy="91" rx="88" ry="62" fill="none" stroke="${c}" stroke-opacity=".13" stroke-width="2" transform="rotate(32 160 91)"/>
<g filter="url(#shadow)"><path d="M160 39c-24 0-39 18-39 39 0 16 9 26 18 36 5 6 7 12 7 17h28c0-5 2-11 7-17 9-10 18-20 18-36 0-21-15-39-39-39Z" fill="url(#bulb)"/><path d="M145 132h30v8c0 5-4 9-9 9h-12c-5 0-9-4-9-9z" fill="${c}"/><path d="M150 155h20" stroke="${c}" stroke-width="5" stroke-linecap="round"/></g>
<path d="m145 79 11 12 20-22" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="73" cy="72" r="5" fill="${c}"/><circle cx="243" cy="118" r="5" fill="${c}" fill-opacity=".65"/><path d="M101 43v14m-7-7h14m104 64v14m-7-7h14" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-opacity=".65"/>
</svg>`;
  }

  if (variant === 3) {
    // A small data landscape with a rising path.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity=".035"/></linearGradient><linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".35"/></linearGradient><filter id="shadow" x="-.2" y="-.2" width="1.5" height="1.6"><feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#102a28" flood-opacity=".13"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="274" cy="41" r="50" fill="#fff" fill-opacity=".4"/><path d="M35 137H285" stroke="${c}" stroke-opacity=".2" stroke-width="2"/><path d="M35 105H285M35 73H285" stroke="${c}" stroke-opacity=".11" stroke-width="2" stroke-dasharray="3 7"/>
<g filter="url(#shadow)"><rect x="59" y="98" width="34" height="39" rx="11" fill="${c}" fill-opacity=".44"/><rect x="108" y="77" width="34" height="60" rx="11" fill="${c}" fill-opacity=".62"/><rect x="157" y="88" width="34" height="49" rx="11" fill="${c}" fill-opacity=".78"/><rect x="206" y="53" width="34" height="84" rx="11" fill="url(#bar)"/></g>
<path d="m57 84 53-24 48 10 65-37" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="m213 31 13 1-5 12" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="110" cy="60" r="5" fill="#fff" stroke="${c}" stroke-width="3"/><circle cx="158" cy="70" r="5" fill="#fff" stroke="${c}" stroke-width="3"/><circle cx="223" cy="34" r="5" fill="#fff" stroke="${c}" stroke-width="3"/>
</svg>`;
  }

  if (variant === 4) {
    // An abstract constellation of related ideas.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity=".035"/></linearGradient><radialGradient id="core"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".72"/></radialGradient><filter id="shadow" x="-.4" y="-.4" width="1.8" height="1.8"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#102a28" flood-opacity=".14"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="50" cy="35" r="31" fill="#fff" fill-opacity=".38"/><circle cx="278" cy="145" r="48" fill="${c}" fill-opacity=".08"/>
<g stroke="${c}" stroke-opacity=".42" stroke-width="3"><path d="m86 90 51-37 53 27 45-37M86 90l45 48 59-58 45 37M137 53l-6 85M190 80l49 37"/></g>
<g filter="url(#shadow)"><circle cx="86" cy="90" r="18" fill="#fff"/><circle cx="137" cy="53" r="14" fill="${c}" fill-opacity=".55"/><circle cx="190" cy="80" r="22" fill="url(#core)"/><circle cx="235" cy="43" r="14" fill="${c}"/><circle cx="131" cy="138" r="15" fill="${c}" fill-opacity=".72"/><circle cx="235" cy="117" r="18" fill="#fff"/></g>
<path d="m182 80 6-7 6 7-6 8z" fill="${c}"/><circle cx="86" cy="90" r="6" fill="${c}"/><circle cx="235" cy="117" r="6" fill="${c}"/><path d="M274 46v14m-7-7h14" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-opacity=".6"/>
</svg>`;
  }

  // A tactile open book with a bookmark ribbon.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}" stop-opacity=".19"/><stop offset="1" stop-color="${c}" stop-opacity=".035"/></linearGradient><linearGradient id="cover" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".65"/></linearGradient><filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.7"><feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#102a28" flood-opacity=".17"/></filter></defs>
<rect width="320" height="180" fill="url(#bg)"/><circle cx="266" cy="37" r="46" fill="#fff" fill-opacity=".42"/><circle cx="46" cy="148" r="31" fill="${c}" fill-opacity=".07"/>
<g filter="url(#shadow)"><path d="M64 56c31-12 62-8 96 8v78c-31-15-63-20-96-8z" fill="#fff"/><path d="M256 56c-31-12-62-8-96 8v78c31-15 63-20 96-8z" fill="#fff"/><path d="M160 64v78" stroke="${c}" stroke-opacity=".24" stroke-width="3"/><path d="M64 56c31-12 62-8 96 8v78c-31-15-63-20-96-8z" fill="none" stroke="${c}" stroke-opacity=".36" stroke-width="3"/><path d="M256 56c-31-12-62-8-96 8v78c31-15 63-20 96-8z" fill="none" stroke="${c}" stroke-opacity=".36" stroke-width="3"/></g>
<path d="M86 76c18-5 38-3 57 5M86 92c18-5 38-3 57 5M86 108c18-5 38-3 57 5M177 81c18-8 38-10 57-5M177 97c18-8 38-10 57-5M177 113c18-8 38-10 57-5" fill="none" stroke="${c}" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>
<path d="M210 61v35l-9-7-9 7V65" fill="url(#cover)"/><path d="M269 112v13m-6-6h12" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-opacity=".65"/>
</svg>`;
}
