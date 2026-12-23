import { displayWidth } from "../../../shared/text-width";
import type { InkRun, InkStyle } from "../ink-run";
import { EIGHTHS, cellsOf, drawDown, drawUp, eighthsOf } from "./blocks";
import { categoryAxis } from "./category-axis";
import { drawCurves, markerOf } from "./curve-layer";
import type { Frame } from "./frame";
import { eighthsPerUnit, frameOf, tickGutter } from "./frame";
import { gridRows, writeCentred } from "./grid";
import type { ChartInk } from "./ink";
import { barColor, seriesColor } from "./ink";
import { legendRows } from "./legend";
import type { XyChart } from "./model";
import { valuesOf } from "./model";
import { exactNumber } from "./numbers";
import { valueScale } from "./scale";

export type ColumnLayout = { slot: number; bar: number; gap: number; labelsEveryBar: boolean };

const WIDEST_BAR = 8;
const MANY_CATEGORIES = 12;
const NARROWEST_SLOT = 2;
const LONE_BAR_GAP_SHARE = 0.25;

export function labelledColumns(chart: XyChart, width: number): ColumnLayout | undefined {
  const bars = chart.series.filter(({ kind }) => kind === "bar");
  const count = bars.length;
  const widestValue = widest(valuesOf(bars).map(exactNumber));
  const gap = count === 1 ? 0 : 1;
  const group = count * (widestValue + gap) + 1;
  const needed = Math.max(widest(chart.categories) + 1, group);
  const roomiest = Math.max(needed, count * (WIDEST_BAR + gap) + NARROWEST_SLOT);
  const slot = Math.min(roomiest, slotWidth(chart, width));
  if (slot < needed) return undefined;
  const outerGap = count === 1 ? Math.max(1, Math.round(slot * LONE_BAR_GAP_SHARE)) : 1;
  const bar = Math.min(WIDEST_BAR, Math.floor((slot - outerGap) / count) - gap);
  return { slot, bar, gap, labelsEveryBar: true };
}

export function denseColumns(chart: XyChart, width: number): ColumnLayout | undefined {
  if (chart.series.length > 1 || chart.categories.length <= MANY_CATEGORIES) return undefined;
  const slot = slotWidth(chart, width);
  if (slot < NARROWEST_SLOT) return undefined;
  return { slot, bar: slot - 1, gap: 0, labelsEveryBar: false };
}

export function columnRows(
  chart: XyChart,
  layout: ColumnLayout,
  width: number,
  ink: ChartInk,
): InkRun[][] {
  const { slot, bar, gap } = layout;
  const barCount = chart.series.filter(({ kind }) => kind === "bar").length;
  const group = barCount * (bar + gap) - gap;
  const inset = Math.floor((slot - group) / 2);
  const columns = slot * chart.categories.length;
  const frame = frameOf({ scale: valueScale(chart), columns, rightGutter: 0, ink });
  const centreOf = (index: number) => frame.left + slot * index + inset + group / 2;
  const labels = drawBars(frame, chart, { ...layout, inset }, ink);
  drawCurves(frame, curvesOf(chart, ink), centreOf, true);
  for (const { centre, row, text, style } of labels)
    writeCentred(frame.grid, centre, row, text, style);
  const axis = categoryAxis({
    labels: chart.categories.map((text, i) => ({ text, centre: centreOf(i) })),
    title: chart.xTitle,
    columns: frame.left + columns,
    ink,
  });
  return [...legendRows(chart.series, width, ink), ...gridRows([...frame.grid, ...axis])];
}

type ValueLabel = { centre: number; row: number; text: string; style: InkStyle };

function drawBars(
  frame: Frame,
  chart: XyChart,
  { slot, bar, gap, labelsEveryBar, inset }: ColumnLayout & { inset: number },
  ink: ChartInk,
): ValueLabel[] {
  const bars = chart.series.flatMap((series, at) =>
    series.kind === "bar" ? [{ series, at }] : [],
  );
  const isAlone = chart.series.length === 1;
  const peak = Math.max(...valuesOf(chart.series));
  const unit = eighthsPerUnit(frame, EIGHTHS);
  const isUnderCurve = bars.length < chart.series.length;
  return bars.flatMap(({ series, at }, position) =>
    series.values.flatMap((value, category): ValueLabel[] => {
      const isPeak = isAlone && value === peak;
      const color = isAlone ? barColor(ink, isPeak) : seriesColor(ink, at, chart.series.length);
      const from = frame.left + slot * category + inset + position * (bar + gap);
      const eighths = eighthsOf(value, unit);
      const draw = value < 0 ? drawDown : drawUp;
      const base = value < 0 ? frame.zeroRow + 1 : frame.zeroRow;
      for (let x = from; x < from + bar; x++)
        draw(frame.grid, { x, y: base, eighths, style: { color } });
      const isLabelled = labelsEveryBar || series.values.indexOf(peak) === category;
      if (!isLabelled) return [];
      const text = exactNumber(value);
      const centre = from + bar / 2;
      const isInside = isUnderCurve && eighths >= EIGHTHS && displayWidth(text) <= bar;
      if (isInside) return [{ centre, row: base, text, style: { color, isInverse: true } }];
      const row = value < 0 ? base + cellsOf(eighths) : base - cellsOf(eighths);
      return [{ centre, row, text, style: { color: ink.text, isBold: isPeak } }];
    }),
  );
}

function curvesOf(chart: XyChart, ink: ChartInk) {
  return chart.series.flatMap(({ kind, values }, at) =>
    kind === "line"
      ? [{ values, marker: markerOf(at), color: seriesColor(ink, at, chart.series.length) }]
      : [],
  );
}

function slotWidth(chart: XyChart, width: number): number {
  return Math.floor((width - tickGutter(valueScale(chart))) / chart.categories.length);
}

function widest(texts: string[]): number {
  return Math.max(...texts.map(displayWidth));
}
