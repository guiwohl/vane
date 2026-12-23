import { displayWidth } from "../../../shared/text-width";
import type { Grid } from "./grid";
import { GRID_DOT, blankGrid, put, write } from "./grid";
import type { ChartInk } from "./ink";
import { tickLabels } from "./numbers";
import type { Scale } from "./scale";
import { fractionOf } from "./scale";

export type Frame = {
  grid: Grid;
  left: number;
  columns: number;
  plotRows: number;
  scale: Scale;
  zeroRow: number;
};

type FrameSpec = { scale: Scale; columns: number; rightGutter: number; ink: ChartInk };

const TARGET_ROWS = 10;
const MIN_ROWS_PER_INTERVAL = 2;
const HEADROOM_ROWS = 1;
const TICK_GAP = 1;
const GRID_DOT_SPACING = 2;
const BASELINE = "▔";

export function tickGutter(scale: Scale): number {
  return Math.max(...tickLabels(scale.ticks).map(displayWidth)) + TICK_GAP;
}

export function frameOf({ scale, columns, rightGutter, ink }: FrameSpec): Frame {
  const intervals = scale.ticks.length - 1;
  const plotRows = intervals * Math.max(MIN_ROWS_PER_INTERVAL, Math.round(TARGET_ROWS / intervals));
  const left = tickGutter(scale);
  const hasZero = scale.low <= 0 && scale.high >= 0;
  const grid = blankGrid(
    left + columns + rightGutter,
    HEADROOM_ROWS + plotRows + (hasZero ? 1 : 0),
  );
  const frame = { grid, left, columns, plotRows, scale, zeroRow: 0 };
  drawTicks(frame, ink);
  if (!hasZero) return { ...frame, zeroRow: plotRows };
  const zeroRow = rowAbove(frame, 0);
  fillRow(frame, zeroRow, " ", ink.grid);
  fillRow(frame, zeroRow + 1, BASELINE, ink.quiet);
  return { ...frame, zeroRow };
}

export function eighthsPerUnit({ plotRows, scale }: Frame, eighths: number): number {
  return (plotRows * eighths) / (scale.high - scale.low);
}

function drawTicks(frame: Frame, ink: ChartInk): void {
  const labels = tickLabels(frame.scale.ticks);
  frame.scale.ticks.forEach((tick, i) => {
    const row = rowAbove(frame, tick);
    const label = labels[i]!;
    fillRow(frame, row, GRID_DOT, ink.grid, GRID_DOT_SPACING);
    write(frame.grid, frame.left - TICK_GAP - displayWidth(label), row, label, {
      color: ink.quiet,
    });
  });
}

function rowAbove({ plotRows, scale }: Frame, tick: number): number {
  return Math.round(plotRows * (1 - fractionOf(scale, tick)));
}

function fillRow(
  { grid, left, columns }: Frame,
  row: number,
  glyph: string,
  color: string | undefined,
  spacing = 1,
): void {
  for (let x = left; x < left + columns; x += spacing) put(grid, x, row, glyph, { color });
}
