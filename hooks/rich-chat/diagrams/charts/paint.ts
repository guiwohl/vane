import type { InkRun } from "../ink-run";
import { columnRows, denseColumns, labelledColumns } from "./columns";
import { curveRows } from "./curves";
import type { ChartInk } from "./ink";
import type { Chart, XyChart } from "./model";
import { barRows } from "./rows";
import { shareRows } from "./shares";

const MOST_BAR_ROWS = 40;

export function paintChart(chart: Chart, width: number, ink: ChartInk): InkRun[][] {
  return chart.kind === "pie" ? shareRows(chart, width, ink) : xyRows(chart, width, ink);
}

function xyRows(chart: XyChart, width: number, ink: ChartInk): InkRun[][] {
  if (chart.isHorizontal) return barRows(chart, width, ink);
  if (chart.series.every(({ kind }) => kind === "line")) return curveRows(chart, width, ink);
  const layout = labelledColumns(chart, width) ?? denseColumns(chart, width);
  if (layout !== undefined) return columnRows(chart, layout, width, ink);
  const bars = chart.categories.length * chart.series.length;
  return bars <= MOST_BAR_ROWS ? barRows(chart, width, ink) : curveRows(chart, width, ink);
}
