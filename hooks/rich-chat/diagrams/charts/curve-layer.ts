import type { InkStyle } from "../ink-run";
import type { Point } from "./braille";
import { DOTS_ACROSS, DOTS_DOWN, drawSegment } from "./braille";
import type { Frame } from "./frame";
import { put } from "./grid";
import { fractionOf } from "./scale";

export type Curve = { values: number[]; marker: string; color: string | undefined };

export type ColumnAt = (index: number) => number;

const MARKERS = ["●", "■", "▲", "◆", "○", "□", "△", "◇"] as const;
const FIRST_PLOT_ROW = 1;

export function markerOf(series: number): string {
  return MARKERS[series % MARKERS.length]!;
}

export function drawCurves(
  frame: Frame,
  curves: Curve[],
  columnAt: ColumnAt,
  showsMarkers: boolean,
): void {
  for (const curve of [...curves].reverse()) drawCurve(frame, curve, columnAt, showsMarkers);
}

export function curveRow(frame: Frame, value: number): number {
  return Math.floor(dotRow(frame, value) / DOTS_DOWN);
}

function drawCurve(
  frame: Frame,
  { values, marker, color }: Curve,
  columnAt: ColumnAt,
  showsMarkers: boolean,
): void {
  const style: InkStyle = { color };
  const points = values.map((value, i): Point => ({
    x: columnAt(i) * DOTS_ACROSS,
    y: dotRow(frame, value),
  }));
  points.slice(1).forEach((point, i) => drawSegment(frame.grid, points[i]!, point, style));
  points.forEach(({ x, y }, i) => {
    if (!showsMarkers && i < points.length - 1) return;
    const column = Math.floor(x / DOTS_ACROSS);
    const row = Math.floor(y / DOTS_DOWN);
    const background = frame.grid[row]?.[column]?.style.background;
    put(frame.grid, column, row, marker, { color, background });
  });
}

function dotRow({ plotRows, scale }: Frame, value: number): number {
  const dots = plotRows * DOTS_DOWN - 1;
  return FIRST_PLOT_ROW * DOTS_DOWN + Math.round((1 - fractionOf(scale, value)) * dots);
}
