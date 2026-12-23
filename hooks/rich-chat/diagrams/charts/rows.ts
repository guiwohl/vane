import { clipEnd, displayWidth } from "../../../shared/text-width";
import type { InkRun } from "../ink-run";
import { EIGHTHS, cellsOf, drawLeft, drawRight, eighthsOf } from "./blocks";
import type { Grid } from "./grid";
import { blankGrid, gridRows, put, write } from "./grid";
import type { ChartInk } from "./ink";
import { barColor, seriesColor } from "./ink";
import type { XyChart } from "./model";
import { valuesOf } from "./model";
import { exactNumber } from "./numbers";

const WIDEST_PLOT = 60;
const LABEL_GAP = 2;
const VALUE_GAP = 1;
const LABEL_SHARE = 0.4;
const MOST_SPACED_ROWS = 8;
const ZERO_LINE = "│";
const NO_VALUE = "–";

type RowLayout = {
  width: number;
  categoryWidth: number;
  nameWidth: number;
  isStacked: boolean;
  isSpaced: boolean;
  bars: BarRoom;
};

type BarRoom = { zero: number; eighthsPerUnit: number; hasZeroLine: boolean };

export function barRows(chart: XyChart, width: number, ink: ChartInk): InkRun[][] {
  const layout = layoutOf(chart, width);
  const groups = chart.categories.map((_, category) => groupRows(chart, category, layout, ink));
  const drawn = groups.flatMap((group, i) =>
    i > 0 && layout.isSpaced ? [...spacer(layout, ink), ...group] : group,
  );
  const rows = gridRows(drawn);
  if (chart.xTitle === "") return rows;
  return [[{ text: clipEnd(chart.xTitle, width), color: ink.quiet }], ...rows];
}

function layoutOf(chart: XyChart, width: number): RowLayout {
  const isGrouped = chart.series.length > 1;
  const categoryWidth = widest(chart.categories);
  const nameWidth = isGrouped ? widest(chart.series.map(({ name }) => name)) + LABEL_GAP : 0;
  const isStacked = categoryWidth + nameWidth > width * LABEL_SHARE;
  const clippedName = Math.min(nameWidth, Math.floor(width * LABEL_SHARE));
  const labelWidth = isStacked ? clippedName : categoryWidth + LABEL_GAP + clippedName;
  return {
    width,
    categoryWidth,
    nameWidth: clippedName,
    isStacked,
    isSpaced: isGrouped || isStacked || chart.categories.length <= MOST_SPACED_ROWS,
    bars: barRoom(valuesOf(chart.series), labelWidth, width),
  };
}

function barRoom(values: number[], labelWidth: number, width: number): BarRoom {
  const valueWidth = widest(values.map(exactNumber)) + VALUE_GAP;
  const highest = Math.max(0, ...values);
  const deepest = Math.max(0, ...values.map((value) => -value));
  const span = highest + deepest || 1;
  if (deepest === 0) {
    const cells = Math.max(1, Math.min(WIDEST_PLOT, width - labelWidth - valueWidth));
    return { zero: labelWidth, eighthsPerUnit: (cells * EIGHTHS) / span, hasZeroLine: false };
  }
  const sides = highest > 0 ? 2 : 1;
  const free = Math.min(WIDEST_PLOT, width - labelWidth - sides * valueWidth - 1);
  const eighthsPerUnit = (Math.max(2, free - 1) * EIGHTHS) / span;
  const below = Math.ceil((deepest * eighthsPerUnit) / EIGHTHS);
  return { zero: labelWidth + valueWidth + below + 1, eighthsPerUnit, hasZeroLine: true };
}

function groupRows(chart: XyChart, category: number, layout: RowLayout, ink: ChartInk): Grid {
  const { width, isStacked, categoryWidth } = layout;
  const label = clipEnd(chart.categories[category]!, width);
  const bars = blankGrid(width, chart.series.length);
  chart.series.forEach((_, row) => drawBarRow(bars, row, chart, category, layout, ink));
  if (!isStacked) {
    write(bars, categoryWidth - displayWidth(label), 0, label, { color: ink.text });
    return bars;
  }
  const heading = blankGrid(width, 1);
  write(heading, 0, 0, label, { color: ink.text });
  return [...heading, ...bars];
}

function drawBarRow(
  grid: Grid,
  row: number,
  chart: XyChart,
  category: number,
  layout: RowLayout,
  ink: ChartInk,
): void {
  const { bars, nameWidth, isStacked, categoryWidth } = layout;
  const { name, values } = chart.series[row]!;
  const isAlone = chart.series.length === 1;
  const value = values[category];
  const isPeak = isAlone && value === Math.max(...values);
  const color = isAlone ? barColor(ink, isPeak) : seriesColor(ink, row, chart.series.length);
  const nameFrom = isStacked ? 0 : categoryWidth + LABEL_GAP;
  if (!isAlone)
    write(grid, nameFrom, row, clipEnd(name, nameWidth - LABEL_GAP), { color: ink.quiet });
  if (bars.hasZeroLine) put(grid, bars.zero - 1, row, ZERO_LINE, { color: ink.grid });
  if (value === undefined) {
    write(grid, bars.zero, row, NO_VALUE, { color: ink.quiet });
    return;
  }
  const eighths = eighthsOf(value, bars.eighthsPerUnit);
  const text = exactNumber(value);
  const textStyle = { color: ink.text, isBold: isPeak };
  if (value < 0) {
    const from = bars.zero - 2;
    drawLeft(grid, { x: from, y: row, eighths, style: { color } });
    const end = from - cellsOf(eighths) - VALUE_GAP + 1;
    write(grid, end - displayWidth(text), row, text, textStyle);
    return;
  }
  drawRight(grid, { x: bars.zero, y: row, eighths, style: { color } });
  const gap = eighths === 0 && !bars.hasZeroLine ? 0 : VALUE_GAP;
  write(grid, bars.zero + cellsOf(eighths) + gap, row, text, textStyle);
}

function spacer({ width, bars }: RowLayout, ink: ChartInk): Grid {
  const blank = blankGrid(width, 1);
  if (bars.hasZeroLine) put(blank, bars.zero - 1, 0, ZERO_LINE, { color: ink.grid });
  return blank;
}

function widest(texts: string[]): number {
  return Math.max(...texts.map(displayWidth));
}
