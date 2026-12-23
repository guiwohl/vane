import { clipEnd, displayWidth } from "../../../shared/text-width";
import type { InkRun } from "../ink-run";
import { EIGHTHS, drawRight, eighthsOf } from "./blocks";
import type { Grid } from "./grid";
import { blankGrid, gridRows, write } from "./grid";
import type { ChartInk } from "./ink";
import type { PieChart, Slice } from "./model";
import { exactNumber } from "./numbers";

const WIDEST_CHART = 72;
const COLUMN_GAP = 2;
const LABEL_SHARE = 0.4;
const NARROWEST_BAR = 4;
const PERCENT = 100;
const SEAM_EIGHTHS = 1;
const WHOLE_TOLERANCE = 0.05;

type Column = { from: number; width: number; texts: string[] };

export function shareRows(chart: PieChart, available: number, ink: ChartInk): InkRun[][] {
  const width = Math.min(available, WIDEST_CHART);
  const total = chart.slices.reduce((sum, { value }) => sum + value, 0);
  const strip = blankGrid(width, 2);
  drawStrip(strip, stripCells(chart.slices, total, width), ink);
  return gridRows([...strip, ...listing(chart, total, width, ink)]);
}

function listing(chart: PieChart, total: number, width: number, ink: ChartInk): Grid {
  const { slices } = chart;
  const longest = Math.floor(width * LABEL_SHARE);
  const labels = columnFrom(
    0,
    slices.map(({ label }) => clipEnd(label, longest)),
  );
  const percents = columnFrom(after(labels), percentTexts(slices, total));
  const values = columnFrom(
    after(percents),
    chart.showsValues ? slices.map(({ value }) => exactNumber(value)) : [],
  );
  const barFrom = chart.showsValues ? after(values) : after(percents);
  const cells = width - barFrom;
  const unit = (cells * EIGHTHS) / slices[0]!.value;
  const grid = blankGrid(width, slices.length);
  slices.forEach(({ value }, row) => {
    write(grid, 0, row, labels.texts[row]!, { color: ink.text });
    writeRight(grid, percents, row, { color: ink.text, isBold: true });
    if (chart.showsValues) writeRight(grid, values, row, { color: ink.quiet });
    if (cells < NARROWEST_BAR) return;
    const style = { color: sliceColor(ink, row) };
    drawRight(grid, { x: barFrom, y: row, eighths: eighthsOf(value, unit), style });
  });
  return grid;
}

function columnFrom(from: number, texts: string[]): Column {
  return { from, width: Math.max(0, ...texts.map(displayWidth)), texts };
}

function after({ from, width }: Column): number {
  return from + width + COLUMN_GAP;
}

function writeRight(grid: Grid, column: Column, row: number, style: Omit<InkRun, "text">): void {
  const text = column.texts[row]!;
  write(grid, column.from + column.width - displayWidth(text), row, text, style);
}

function percentTexts(slices: Slice[], total: number): string[] {
  const shares = slices.map(({ value }) => (value / total) * PERCENT);
  const areWhole = shares.every((share) => Math.abs(share - Math.round(share)) < WHOLE_TOLERANCE);
  return shares.map((share) => `${share.toFixed(areWhole ? 0 : 1)}%`);
}

function drawStrip(strip: Grid, cells: number[], ink: ChartInk): void {
  let x = 0;
  cells.forEach((count, i) => {
    if (count === 0) return;
    const isLast = cells.slice(i + 1).every((later) => later === 0);
    const eighths = count * EIGHTHS - (isLast ? 0 : SEAM_EIGHTHS);
    drawRight(strip, { x, y: 0, eighths, style: { color: sliceColor(ink, i) } });
    x += count;
  });
}

function stripCells(slices: Slice[], total: number, width: number): number[] {
  const cells = slices.map(({ value }) =>
    value === 0 ? 0 : Math.max(1, Math.round((value / total) * width)),
  );
  let excess = cells.reduce((sum, count) => sum + count, 0) - width;
  while (excess !== 0) {
    const largest = cells.indexOf(Math.max(...cells));
    if (cells[largest]! <= 1 && excess > 0) break;
    cells[largest]! -= Math.sign(excess);
    excess -= Math.sign(excess);
  }
  return cells;
}

function sliceColor(ink: ChartInk, at: number): string {
  return ink.hues[at] ?? ink.quiet;
}
