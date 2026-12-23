import type { InkStyle } from "../ink-run";
import { FULL_BLOCK } from "./blocks";
import type { Grid } from "./grid";
import { put } from "./grid";

export type Point = { x: number; y: number };

export const DOTS_ACROSS = 2;
export const DOTS_DOWN = 4;

const BRAILLE_BASE = 0x2800;
const BRAILLE_LAST = 0x28ff;
const DOT_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const;

export function drawSegment(grid: Grid, from: Point, to: Point, style: InkStyle): void {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
  for (let step = 0; step <= steps; step++) {
    const share = step / steps;
    const x = Math.round(from.x + (to.x - from.x) * share);
    const y = Math.round(from.y + (to.y - from.y) * share);
    drawDot(grid, { x, y }, style);
  }
}

function drawDot(grid: Grid, { x, y }: Point, style: InkStyle): void {
  const column = Math.floor(x / DOTS_ACROSS);
  const row = Math.floor(y / DOTS_DOWN);
  const beneath = grid[row]?.[column];
  if (beneath === undefined) return;
  const bit = DOT_BITS[y % DOTS_DOWN]![x % DOTS_ACROSS]!;
  const isSameCurve = beneath.style.color === style.color;
  const kept = isSameCurve ? brailleBits(beneath.glyph) : 0;
  const background = beneath.glyph === FULL_BLOCK ? beneath.style.color : beneath.style.background;
  put(grid, column, row, String.fromCharCode(BRAILLE_BASE + (kept | bit)), {
    ...style,
    background,
  });
}

function brailleBits(glyph: string): number {
  const code = glyph.charCodeAt(0);
  return code >= BRAILLE_BASE && code <= BRAILLE_LAST ? code - BRAILLE_BASE : 0;
}
