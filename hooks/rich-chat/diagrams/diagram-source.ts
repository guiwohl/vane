import { renderMermaidAscii, setChartSize } from "../../vendor/mermaid-text.js";

const QUOTED_COMMA = "\uE000";
const X_AXIS_LIST = /^(\s*x-axis\b[^[\n]*\[)([^\]\n]*)\]/m;
const DECISION_NODE = /(\w)\{(?!\{)([^{}\n]*)\}(?!\})/g;
const DETACHED_EDGE_START = /│ ├/g;
const EDGE_LABEL_GAP = /(-->|-\.->|==>|---|-\.-|===)[ \t]+\|/g;
const CHART_HEADER = /^\s*xychart/;
const STATE_HEADER = /^\s*stateDiagram/;
const START_POINT = /^(\s*)\[\*\](?=\s*-->)/gm;
const END_POINT = /(-->\s*)\[\*\]/g;
const START = { id: "s_start", name: "● start" } as const;
const END = { id: "e_end", name: "◉ end" } as const;
const FLOWCHART_HEADER = /^\s*(flowchart|graph)\b/;
const BLANK_ROW = /^[\s│|]*$/;
const CHART_MARGIN = 12;
const WIDEST_CHART = 64;
const CHART_ROWS = 12;
const ROW_GAP = 3;

export function renderArt(source: string, columns: number): string {
  const isChart = CHART_HEADER.test(source);
  if (isChart) setChartSize(Math.min(WIDEST_CHART, columns - CHART_MARGIN), CHART_ROWS);
  const options = { colorMode: "none", paddingX: 3, paddingY: ROW_GAP } as const;
  const art = tidy(renderMermaidAscii(fixSource(source), options));
  if (STATE_HEADER.test(source)) return dropBlankRows(withPointNames(art));
  return isChart ? art : joinEdgeStarts(dropBlankRows(art));
}

function fixSource(source: string): string {
  if (STATE_HEADER.test(source)) return namedPoints(source);
  const spaced = source
    .replace(X_AXIS_LIST, (_, head: string, items: string) => `${head}${unquote(items)}]`)
    .replace(EDGE_LABEL_GAP, "$1|");
  return FLOWCHART_HEADER.test(source) ? spaced.replace(DECISION_NODE, "$1[$2]") : spaced;
}

function namedPoints(source: string): string {
  return source.replace(START_POINT, `$1${START.id}`).replace(END_POINT, `$1${END.id}`);
}

function unquote(items: string): string {
  return items.replace(/"([^"]*)"/g, (_, inner: string) => inner.replaceAll(",", QUOTED_COMMA));
}

function tidy(art: string): string {
  return art
    .replace(/[ \t]+$/gm, "")
    .trimEnd()
    .replaceAll(QUOTED_COMMA, ",")
    .replaceAll("▶", "►")
    .replaceAll("◀", "◄");
}

function withPointNames(art: string): string {
  return art.replaceAll(START.id, START.name).replaceAll(END.id, END.name);
}

function dropBlankRows(art: string): string {
  return art
    .split("\n")
    .filter((line) => !BLANK_ROW.test(line))
    .join("\n");
}

function joinEdgeStarts(art: string): string {
  return art.replaceAll(DETACHED_EDGE_START, "├──");
}
