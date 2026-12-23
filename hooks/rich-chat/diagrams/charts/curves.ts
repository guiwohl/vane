import { displayWidth } from "../../../shared/text-width";
import type { InkRun } from "../ink-run";
import type { AxisLabel } from "./category-axis";
import { categoryAxis } from "./category-axis";
import type { ColumnAt, Curve } from "./curve-layer";
import { curveRow, drawCurves, markerOf } from "./curve-layer";
import type { EndLabel } from "./end-labels";
import { endLabels, placeEndLabels } from "./end-labels";
import type { Frame } from "./frame";
import { frameOf, tickGutter } from "./frame";
import { gridRows, write, writeOverGrid } from "./grid";
import type { ChartInk } from "./ink";
import { seriesColor } from "./ink";
import { legendRows } from "./legend";
import type { XyChart } from "./model";
import { valuesOf } from "./model";
import { exactNumber, tickLabels } from "./numbers";
import { fractionOf, roundScale, valueScale } from "./scale";

const WIDEST_PLOT = 96;
const WIDEST_SLOT = 14;
const COMFORTABLE_PLOT = 48;
const NARROWEST_MARKED_SLOT = 4;
const VALUE_GAP = 2;
const END_LABEL_GAP = 2;
const END_LABEL_SHARE = 0.4;

export function curveRows(chart: XyChart, width: number, ink: ChartInk): InkRun[][] {
  const scale = valueScale(chart);
  const count = chart.categories.length;
  const room = width - tickGutter(scale);
  const wanted = Math.max(COMFORTABLE_PLOT, count * WIDEST_SLOT);
  const labelsEveryPoint = chart.series.length === 1 && hasRoomForValues(chart, room);
  const ends = endLabels(chart.series, labelsEveryPoint);
  const endWidth = Math.max(0, ...ends.map((text) => displayWidth(text)));
  const showsEnds = endWidth > 0 && endWidth + END_LABEL_GAP <= width * END_LABEL_SHARE;
  const rightGutter = showsEnds ? endWidth + END_LABEL_GAP : 0;
  const columns = Math.min(room - rightGutter, WIDEST_PLOT, wanted);
  const frame = frameOf({ scale, columns, rightGutter, ink });
  const columnAt = columnsAlong(chart, frame);
  const curves = chart.series.map(({ values }, at): Curve => ({
    values,
    marker: markerOf(at),
    color: seriesColor(ink, at, chart.series.length),
  }));
  drawCurves(frame, curves, columnAt, columns / count >= NARROWEST_MARKED_SLOT);
  if (chart.series.length === 1)
    drawValues(frame, chart.series[0]!.values, columnAt, labelsEveryPoint, ink);
  if (showsEnds) drawEnds(frame, chart, ends, columnAt, ink);
  const axis = categoryAxis({
    labels: axisLabels(chart, frame, columnAt),
    title: chart.xTitle,
    columns: frame.left + columns + rightGutter,
    ink,
  });
  const legend = showsEnds ? [] : legendRows(chart.series, width, ink);
  return [...legend, ...gridRows([...frame.grid, ...axis])];
}

function hasRoomForValues(chart: XyChart, room: number): boolean {
  const widest = Math.max(
    ...valuesOf(chart.series).map((value) => displayWidth(exactNumber(value))),
  );
  const plot = Math.min(room, WIDEST_PLOT);
  return plot / chart.categories.length >= widest + VALUE_GAP;
}

function columnsAlong({ categories, xRange }: XyChart, { left, columns }: Frame): ColumnAt {
  const count = categories.length;
  if (xRange === undefined || count === 1)
    return (index) => left + Math.floor(((index + 0.5) * columns) / count);
  return (index) => left + Math.round((index * (columns - 1)) / (count - 1));
}

function axisLabels(chart: XyChart, frame: Frame, columnAt: ColumnAt): AxisLabel[] {
  const { xRange, categories } = chart;
  if (xRange === undefined || categories.length === 1)
    return categories.map((text, i) => ({ text, centre: columnAt(i) + 0.5 }));
  const ticks = roundScale(xRange).ticks.filter((tick) => tick >= xRange.from && tick <= xRange.to);
  const span = { low: xRange.from, high: xRange.to, ticks };
  return tickLabels(ticks).map((text, i) => ({
    text,
    centre: frame.left + fractionOf(span, ticks[i]!) * (frame.columns - 1) + 0.5,
  }));
}

function drawValues(
  frame: Frame,
  values: number[],
  columnAt: ColumnAt,
  labelsEveryPoint: boolean,
  ink: ChartInk,
): void {
  const peak = values.indexOf(Math.max(...values));
  values.forEach((value, i) => {
    if (!labelsEveryPoint && i !== peak) return;
    const text = exactNumber(value);
    const { shift, side } = valuePlace(values, i, displayWidth(text));
    const above = curveRow(frame, value) - 1;
    const row = side === "below" && above + 2 <= frame.plotRows ? above + 2 : above;
    const lastStart = frame.left + frame.columns - displayWidth(text);
    const from = Math.max(frame.left, Math.min(lastStart, columnAt(i) + shift));
    writeOverGrid(frame.grid, from, row, text, { color: ink.text, isBold: i === peak });
  });
}

type ValuePlace = { shift: number; side: "above" | "below" };

function valuePlace(values: number[], at: number, width: number): ValuePlace {
  const value = values[at]!;
  const isRisingTo = (values[at + 1] ?? value) > value;
  const isFallingFrom = (values[at - 1] ?? value) > value;
  const centred = -Math.floor(width / 2);
  if (isRisingTo && isFallingFrom) return { shift: centred, side: "below" };
  if (isRisingTo) return { shift: 1 - width, side: "above" };
  if (isFallingFrom) return { shift: 0, side: "above" };
  return { shift: centred, side: "above" };
}

function drawEnds(
  frame: Frame,
  chart: XyChart,
  ends: string[],
  columnAt: ColumnAt,
  ink: ChartInk,
): void {
  const wanted = chart.series.map(({ values }, at): EndLabel => ({
    text: ends[at]!,
    marker: markerOf(at),
    row: curveRow(frame, values.at(-1)!),
    color: seriesColor(ink, at, chart.series.length),
  }));
  const lastColumn = Math.max(...chart.series.map(({ values }) => columnAt(values.length - 1)));
  for (const { text, row, color, marker } of placeEndLabels(wanted, frame.plotRows)) {
    const from = lastColumn + END_LABEL_GAP;
    write(frame.grid, from, row, text, { color: ink.text });
    if (chart.series.length > 1) write(frame.grid, from, row, marker, { color });
  }
}
