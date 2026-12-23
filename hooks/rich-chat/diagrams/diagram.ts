import { memo } from "../../shared/memo";
import { parseChart } from "./charts/parse";
import type { Chart } from "./charts/model";
import { textList } from "./diagram-list";
import { renderArt } from "./diagram-source";
import { titledSource } from "./diagram-title";
import { TANGLED_DIAGRAM } from "../../vendor/mermaid-text.js";

const MAX_SOURCE_LINES = 80;
const MAX_SOURCE_CHARS = 8000;
const CACHE_LIMIT = 100;
export const DIAGRAM_PADDING = 4;
const LABEL_WRAP = 22;
const TANGLED_NOTE = "Listed because its lines cross too much to draw";
const FLOWCHART_HEADER = /^\s*(flowchart|graph)\s+(LR|RL|TD|TB|BT)\b/i;
const HORIZONTAL_HEADER = /^(\s*(?:flowchart|graph)\s+)(?:LR|RL)\b/i;

const diagramCache = memo<Diagram>(CACHE_LIMIT);

export type Diagram =
  | { kind: "art"; title: string; art: string }
  | { kind: "list"; title: string; lines: string[]; note: string }
  | { kind: "chart"; chart: Chart }
  | { kind: "failed"; reason: string };

export function drawDiagram(source: string, columns: number): Diagram {
  return diagramCache(`${columns}:${source}`, () => safeDiagram(source, columns));
}

function safeDiagram(source: string, columns: number): Diagram {
  const { title, body } = titledSource(source);
  try {
    return buildDiagram(title, body, columns);
  } catch (error) {
    if (error instanceof Error && error.message === TANGLED_DIAGRAM)
      return fallback(title, body, TANGLED_NOTE, TANGLED_DIAGRAM);
    return { kind: "failed", reason: reasonOf(error) };
  }
}

function buildDiagram(title: string, source: string, columns: number): Diagram {
  const limit = columns - DIAGRAM_PADDING;
  if (source.trim() === "") return { kind: "failed", reason: "the diagram is empty" };
  if (source.length > MAX_SOURCE_CHARS || source.split("\n").length > MAX_SOURCE_LINES)
    return { kind: "failed", reason: "the source is too large" };
  const chart = parseChart(source);
  if (chart !== undefined)
    return { kind: "chart", chart: { ...chart, title: chart.title || title } };
  const { art, width } = narrowestArt(source, columns, limit);
  if (width <= limit) return { kind: "art", title, art };
  const note = `Listed because the drawing needs ${width + DIAGRAM_PADDING} columns`;
  return fallback(title, source, note, `the drawing is wider than ${limit} columns`);
}

type SizedArt = { art: string; width: number };

function narrowestArt(source: string, columns: number, limit: number): SizedArt {
  let narrowest: SizedArt = { art: "", width: Infinity };
  for (const candidate of new Set(candidates(source))) {
    const art = renderArt(candidate, columns);
    const width = widestLine(art);
    if (width < narrowest.width) narrowest = { art, width };
    if (width <= limit) return narrowest;
  }
  return narrowest;
}

function fallback(title: string, source: string, note: string, reason: string): Diagram {
  const lines = textList(source);
  return lines.length > 0 ? { kind: "list", title, lines, note } : { kind: "failed", reason };
}

function reasonOf(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split(". Expected")[0]!;
}

function candidates(source: string): string[] {
  if (!FLOWCHART_HEADER.test(source)) return [source];
  const wrapped = wrapLabels(source);
  return [
    source,
    wrapped,
    ...(HORIZONTAL_HEADER.test(wrapped) ? [wrapped.replace(HORIZONTAL_HEADER, "$1TD")] : []),
  ];
}

function wrapLabels(source: string): string {
  return source.replace(/(?<=[[({]"?)[^\])}\n"|]{25,}(?="?[\])}])/g, (label) =>
    wrapWords(label, LABEL_WRAP).join("<br/>"),
  );
}

function wrapWords(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.length - 1;
    const current = lines[last];
    if (current !== undefined && current.length + word.length < width)
      lines[last] = `${current} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function widestLine(art: string): number {
  return Math.max(...art.split("\n").map((line) => [...line].length));
}
