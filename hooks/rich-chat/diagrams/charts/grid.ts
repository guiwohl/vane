import { displayWidth } from "../../../shared/text-width";
import type { InkRun, InkStyle } from "../ink-run";
import { isSameStyle } from "../ink-run";

export type Cell = { glyph: string; style: InkStyle };
export type Grid = Cell[][];

const NO_STYLE: InkStyle = { color: undefined };
const COVERED = "";
export const GRID_DOT = "⡀";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function blankGrid(columns: number, rows: number): Grid {
  return Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => ({ glyph: " ", style: NO_STYLE })),
  );
}

export function put(grid: Grid, x: number, y: number, glyph: string, style: InkStyle): void {
  const row = grid[y];
  if (row === undefined || x < 0 || x >= row.length) return;
  row[x] = { glyph, style };
}

export function write(grid: Grid, x: number, y: number, text: string, style: InkStyle): void {
  let at = x;
  for (const { segment } of segmenter.segment(text)) {
    const cells = displayWidth(segment);
    put(grid, at, y, segment, style);
    for (let covered = 1; covered < cells; covered++) put(grid, at + covered, y, COVERED, style);
    at += cells;
  }
}

export function writeOverGrid(
  grid: Grid,
  x: number,
  y: number,
  text: string,
  style: InkStyle,
): void {
  for (const beside of [x - 1, x + displayWidth(text)])
    if (grid[y]?.[beside]?.glyph === GRID_DOT) put(grid, beside, y, " ", NO_STYLE);
  write(grid, x, y, text, style);
}

export function writeCentred(
  grid: Grid,
  centre: number,
  y: number,
  text: string,
  style: InkStyle,
): void {
  const cells = displayWidth(text);
  const columns = grid[y]?.length ?? 0;
  const from = Math.round(centre - cells / 2);
  writeOverGrid(grid, Math.max(0, Math.min(columns - cells, from)), y, text, style);
}

export function gridRows(grid: Grid): InkRun[][] {
  return grid.map((row) => {
    const runs: InkRun[] = [];
    for (const { glyph, style } of withoutTrailingBlanks(row)) {
      const last = runs.at(-1);
      if (last !== undefined && isSameStyle(last, style)) last.text += glyph;
      else runs.push({ text: glyph, ...style });
    }
    return runs;
  });
}

function withoutTrailingBlanks(row: Cell[]): Cell[] {
  return row.slice(0, row.findLastIndex(({ glyph }) => glyph !== " ") + 1);
}
