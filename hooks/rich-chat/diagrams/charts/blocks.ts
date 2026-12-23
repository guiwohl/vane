import type { InkStyle } from "../ink-run";
import type { Grid } from "./grid";
import { put } from "./grid";

export const EIGHTHS = 8;
export const FULL_BLOCK = "█";

const LOWER_BLOCKS = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇"] as const;
const LEFT_BLOCKS = [" ", "▏", "▎", "▍", "▌", "▋", "▊", "▉"] as const;

type Bar = { x: number; y: number; eighths: number; style: InkStyle };

export function eighthsOf(value: number, eighthsPerUnit: number): number {
  if (value === 0) return 0;
  return Math.max(1, Math.round(Math.abs(value) * eighthsPerUnit));
}

export function cellsOf(eighths: number): number {
  return Math.ceil(eighths / EIGHTHS);
}

export function drawUp(grid: Grid, { x, y, eighths, style }: Bar): void {
  const full = Math.floor(eighths / EIGHTHS);
  for (let i = 0; i < full; i++) put(grid, x, y - i, FULL_BLOCK, style);
  if (eighths % EIGHTHS > 0) put(grid, x, y - full, LOWER_BLOCKS[eighths % EIGHTHS]!, style);
}

export function drawDown(grid: Grid, { x, y, eighths, style }: Bar): void {
  const full = Math.floor(eighths / EIGHTHS);
  for (let i = 0; i < full; i++) put(grid, x, y + i, FULL_BLOCK, style);
  if (eighths % EIGHTHS > 0)
    put(grid, x, y + full, LOWER_BLOCKS[EIGHTHS - (eighths % EIGHTHS)]!, inverted(style));
}

export function drawRight(grid: Grid, { x, y, eighths, style }: Bar): void {
  const full = Math.floor(eighths / EIGHTHS);
  for (let i = 0; i < full; i++) put(grid, x + i, y, FULL_BLOCK, style);
  if (eighths % EIGHTHS > 0) put(grid, x + full, y, LEFT_BLOCKS[eighths % EIGHTHS]!, style);
}

export function drawLeft(grid: Grid, { x, y, eighths, style }: Bar): void {
  const full = Math.floor(eighths / EIGHTHS);
  for (let i = 0; i < full; i++) put(grid, x - i, y, FULL_BLOCK, style);
  if (eighths % EIGHTHS > 0)
    put(grid, x - full, y, LEFT_BLOCKS[EIGHTHS - (eighths % EIGHTHS)]!, inverted(style));
}

function inverted(style: InkStyle): InkStyle {
  return { ...style, isInverse: true };
}
