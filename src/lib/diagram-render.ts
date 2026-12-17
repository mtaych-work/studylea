import { diagramFontFamily, visualBackground, visualLabelFill } from "@/lib/presentation";

/** Fixed palette: the model may only name one of these tones. */
export const DIAGRAM_TONES = { teal: "#0d9488", indigo: "#4f46e5", pink: "#db2777", blue: "#2563eb", violet: "#7c3aed", orange: "#ea580c", emerald: "#059669" } as const;
export type DiagramTone = keyof typeof DIAGRAM_TONES;
const TONES = Object.keys(DIAGRAM_TONES) as DiagramTone[];
const MUTED_BOX = "#2a3a55";
const MAX_LABEL_LENGTH = 30;
// Conservative average glyph width in em for Segoe UI at weight 600, so wrapped lines stay inside their boxes.
const CHAR_WIDTH = 0.6;
const LINE_HEIGHT = 1.25;
const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 180;

export type DiagramNode = { label: string; tone: DiagramTone };
export type DiagramSpec =
  | { layout: "steps"; nodes: DiagramNode[] }
  | { layout: "cycle"; nodes: DiagramNode[] }
  | { layout: "hub"; centre: DiagramNode; nodes: DiagramNode[] }
  | { layout: "compare"; left: { title: string; items: string[] }; right: { title: string; items: string[] } };

type Json = Record<string, unknown>;
type Point = { x: number; y: number };

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

function cleanLabel(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= MAX_LABEL_LENGTH) return text;
  const cut = text.slice(0, MAX_LABEL_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 8 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.\-–]+$/, "");
}

function toneAt(item: unknown, index: number): DiagramTone {
  const tone = isObject(item) ? item.tone : undefined;
  return TONES.includes(tone as DiagramTone) ? tone as DiagramTone : TONES[index % TONES.length];
}

function nodesFrom(value: unknown, min: number, max: number, offset = 0): DiagramNode[] | null {
  if (!Array.isArray(value)) return null;
  const nodes = value
    .map((item, index) => ({ label: cleanLabel(isObject(item) ? item.label : item), tone: toneAt(item, index + offset) }))
    .filter((node) => node.label)
    .slice(0, max);
  return nodes.length >= min ? nodes : null;
}

/** Validates and trims a model-proposed diagram. Returns null when the shape cannot be drawn. */
export function parseDiagramSpec(value: unknown): DiagramSpec | null {
  if (!isObject(value)) return null;
  if (value.layout === "steps") {
    const nodes = nodesFrom(value.nodes, 2, 3);
    return nodes ? { layout: "steps", nodes } : null;
  }
  if (value.layout === "cycle") {
    const nodes = nodesFrom(value.nodes, 3, 4);
    return nodes ? { layout: "cycle", nodes } : null;
  }
  if (value.layout === "hub") {
    const centre = nodesFrom([value.centre], 1, 1)?.[0];
    const nodes = nodesFrom(value.nodes, 2, 6, 1);
    return centre && nodes ? { layout: "hub", centre, nodes } : null;
  }
  if (value.layout === "compare") {
    const side = (raw: unknown) => {
      if (!isObject(raw)) return null;
      const title = cleanLabel(raw.title);
      const items = nodesFrom(raw.items, 1, 3)?.map((node) => node.label);
      return title && items ? { title, items } : null;
    };
    const left = side(value.left), right = side(value.right);
    return left && right ? { layout: "compare", left, right } : null;
  }
  return null;
}

/** Every label the diagram shows, in reading order. */
export function diagramLabels(spec: DiagramSpec): string[] {
  if (spec.layout === "steps" || spec.layout === "cycle") return spec.nodes.map((node) => node.label);
  if (spec.layout === "hub") return [spec.centre.label, ...spec.nodes.map((node) => node.label)];
  return [spec.left.title, ...spec.left.items, spec.right.title, ...spec.right.items];
}

function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    let rest = word;
    // A word longer than a whole line is split so it still fits its box.
    while (rest.length > maxChars) {
      if (line) { lines.push(line); line = ""; }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    const candidate = line ? `${line} ${rest}` : rest;
    if (line && candidate.length > maxChars) { lines.push(line); line = rest; } else { line = candidate; }
  }
  if (line) lines.push(line);
  return lines;
}

/** Picks one font size for every label so each fits maxWidth in at most maxLines lines; the smallest size is truncated with an ellipsis if still needed. */
function fitLabels(texts: string[], maxWidth: number, maxLines: number, fsMax = 12): { fs: number; lines: string[][] } {
  for (let fs = fsMax; fs >= 9; fs--) {
    const perLine = Math.floor(maxWidth / (fs * CHAR_WIDTH));
    const lines = texts.map((text) => wrapText(text, perLine));
    if (lines.every((item) => item.length <= maxLines)) return { fs, lines };
  }
  const perLine = Math.floor(maxWidth / (9 * CHAR_WIDTH));
  return {
    fs: 9,
    lines: texts.map((text) => {
      const wrapped = wrapText(text, perLine);
      if (wrapped.length <= maxLines) return wrapped;
      const kept = wrapped.slice(0, maxLines);
      kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, perLine - 1).trimEnd()}…`;
      return kept;
    }),
  };
}

/** Height for a box that holds the tallest label of its group, never below minimum. */
function groupHeight(lines: string[][], fs: number, minimum: number): number {
  const tallest = Math.max(...lines.map((item) => item.length));
  return Math.max(minimum, tallest * fs * LINE_HEIGHT + 14);
}

const round = (value: number) => Math.round(value * 10) / 10;

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char);
}

function box(cx: number, cy: number, width: number, height: number, fill: string): string {
  return `<rect x="${round(cx - width / 2)}" y="${round(cy - height / 2)}" width="${round(width)}" height="${round(height)}" rx="10" fill="${fill}"/>`;
}

/** One <text> element per line, centred on cx and vertically centred on cy. */
function label(cx: number, cy: number, fs: number, lines: string[], fill: string): string {
  const lineGap = fs * LINE_HEIGHT;
  const firstBaseline = cy - ((lines.length - 1) * lineGap) / 2 + fs * 0.36;
  return lines.map((line, index) => `<text x="${round(cx)}" y="${round(firstBaseline + index * lineGap)}" font-family="${diagramFontFamily}" font-size="${fs}" font-weight="600" fill="${fill}" text-anchor="middle">${escapeXml(line)}</text>`).join("");
}

/** Shortens the segment a→b so it starts and ends just outside two equal boxes centred on a and b. */
function trimBetween(a: Point, b: Point, width: number, height: number): string {
  const dx = b.x - a.x, dy = b.y - a.y;
  const pad = 4;
  const t = Math.min(
    dx ? (width / 2 + pad) / Math.abs(dx) : Infinity,
    dy ? (height / 2 + pad) / Math.abs(dy) : Infinity,
  );
  const x1 = a.x + dx * t, y1 = a.y + dy * t, x2 = b.x - dx * t, y2 = b.y - dy * t;
  return `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${visualLabelFill}" stroke-width="2.5" marker-end="url(#arrow)"/>`;
}

function renderSteps(nodes: DiagramNode[]): string {
  const gap = nodes.length === 2 ? 40 : 22;
  const width = (VIEW_WIDTH - 24 - gap * (nodes.length - 1)) / nodes.length;
  const { fs, lines } = fitLabels(nodes.map((node) => node.label), width - 14, 3);
  const height = groupHeight(lines, fs, 44);
  const centres = nodes.map((_, index) => ({ x: 12 + width / 2 + index * (width + gap), y: VIEW_HEIGHT / 2 }));
  const boxes = nodes.map((node, index) => box(centres[index].x, centres[index].y, width, height, DIAGRAM_TONES[node.tone]) + label(centres[index].x, centres[index].y, fs, lines[index], "#ffffff")).join("");
  const arrows = centres.slice(1).map((centre, index) => trimBetween(centres[index], centre, width, height)).join("");
  return boxes + arrows;
}

function renderCycle(nodes: DiagramNode[]): string {
  const count = nodes.length;
  const width = count === 3 ? 96 : 84;
  const radiusX = count === 3 ? 100 : 110;
  const { fs, lines } = fitLabels(nodes.map((node) => node.label), width - 14, 3);
  const height = groupHeight(lines, fs, 44);
  // Shrink the vertical radius so the top and bottom boxes keep their padding.
  const radiusY = Math.min(56, VIEW_HEIGHT / 2 - height / 2 - 8);
  const centres = nodes.map((_, index) => {
    const angle = ((-90 + (index * 360) / count) * Math.PI) / 180;
    return { x: VIEW_WIDTH / 2 + radiusX * Math.cos(angle), y: VIEW_HEIGHT / 2 + radiusY * Math.sin(angle) };
  });
  const boxes = nodes.map((node, index) => box(centres[index].x, centres[index].y, width, height, DIAGRAM_TONES[node.tone]) + label(centres[index].x, centres[index].y, fs, lines[index], "#ffffff")).join("");
  const arrows = centres.map((centre, index) => trimBetween(centre, centres[(index + 1) % count], width, height)).join("");
  return boxes + arrows;
}

function renderHub(centre: DiagramNode, nodes: DiagramNode[]): string {
  const { fs, lines } = fitLabels([centre.label, ...nodes.map((node) => node.label)], 74, 3);
  const height = groupHeight(lines, fs, 44);
  const centreBox = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2, width: 92 };
  const leftCount = Math.ceil(nodes.length / 2);
  const rowsFor = (count: number) => count === 1 ? [90] : count === 2 ? [62, 118] : [40, 90, 140];
  const satellites = [
    ...nodes.slice(0, leftCount).map((node, index) => ({ node, index: index + 1, cx: 52, y: rowsFor(leftCount)[index], edgeX: centreBox.x - centreBox.width / 2, sideX: 96 })),
    ...nodes.slice(leftCount).map((node, index) => ({ node, index: leftCount + index + 1, cx: 268, y: rowsFor(nodes.length - leftCount)[index], edgeX: centreBox.x + centreBox.width / 2, sideX: 224 })),
  ];
  const connectors = satellites.map((item) => `<line x1="${round(item.edgeX)}" y1="${centreBox.y}" x2="${item.sideX}" y2="${item.y}" stroke="${visualLabelFill}" stroke-width="2"/>`).join("");
  const centreBoxSvg = box(centreBox.x, centreBox.y, centreBox.width, height, DIAGRAM_TONES[centre.tone]) + label(centreBox.x, centreBox.y, fs, lines[0], "#ffffff");
  const satelliteSvg = satellites.map((item) => box(item.cx, item.y, 88, height, DIAGRAM_TONES[item.node.tone]) + label(item.cx, item.y, fs, lines[item.index], "#ffffff")).join("");
  return connectors + centreBoxSvg + satelliteSvg;
}

function renderCompare(left: { title: string; items: string[] }, right: { title: string; items: string[] }): string {
  const headingHeight = 40, itemHeight = 34, itemGap = 40;
  const { fs, lines } = fitLabels([left.title, ...left.items, right.title, ...right.items], 116, 2, 10);
  const panels = [
    { x: 12, title: left.title, items: left.items, color: DIAGRAM_TONES.teal, lines: lines.slice(0, 1 + left.items.length) },
    { x: 168, title: right.title, items: right.items, color: DIAGRAM_TONES.pink, lines: lines.slice(1 + left.items.length) },
  ];
  return panels.map((panel) => {
    const centreX = panel.x + 70;
    const heading = box(centreX, 10 + headingHeight / 2, 140, headingHeight, panel.color) + label(centreX, 10 + headingHeight / 2, fs, panel.lines[0], "#ffffff");
    const items = panel.items.map((_, index) => {
      const cy = 58 + index * itemGap + itemHeight / 2;
      return box(centreX, cy, 128, itemHeight, MUTED_BOX) + label(centreX, cy, fs, panel.lines[index + 1], visualLabelFill);
    }).join("");
    return heading + items;
  }).join("");
}

/** Draws a validated diagram spec as a themed SVG. Geometry is fixed per layout, so labels cannot overlap or leave the viewBox. */
export function renderDiagram(spec: DiagramSpec): string {
  const body = spec.layout === "steps" ? renderSteps(spec.nodes)
    : spec.layout === "cycle" ? renderCycle(spec.nodes)
    : spec.layout === "hub" ? renderHub(spec.centre, spec.nodes)
    : renderCompare(spec.left, spec.right);
  return `<svg viewBox="0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(diagramLabels(spec).join(", "))}"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="${visualLabelFill}"/></marker></defs><rect x="0" y="0" width="${VIEW_WIDTH}" height="${VIEW_HEIGHT}" rx="20" fill="${visualBackground}"/>${body}</svg>`;
}
