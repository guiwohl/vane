import { exactNumber } from "./numbers";
import type { Series } from "./model";

export type EndLabel = { text: string; marker: string; row: number; color: string | undefined };

const MARKER_SPACE = "  ";

export function endLabels(series: Series[], labelsEveryPoint: boolean): string[] {
  const [first] = series;
  if (series.length === 1 && first !== undefined) return [loneLabel(first, labelsEveryPoint)];
  return series.map(({ name, values }) => `${MARKER_SPACE}${name} ${exactNumber(values.at(-1)!)}`);
}

export function placeEndLabels(labels: EndLabel[], lastRow: number): EndLabel[] {
  const sorted = [...labels].sort((a, b) => a.row - b.row);
  const placed: EndLabel[] = [];
  sorted.forEach((label) => {
    const free = (placed.at(-1)?.row ?? -1) + 1;
    placed.push({ ...label, row: Math.max(free, label.row) });
  });
  let floor = lastRow;
  for (const label of [...placed].reverse()) {
    label.row = Math.min(label.row, floor);
    floor = label.row - 1;
  }
  return placed;
}

function loneLabel({ name, isNamed, values }: Series, labelsEveryPoint: boolean): string {
  if (labelsEveryPoint) return isNamed ? name : "";
  const isPeakLast = values.at(-1) === Math.max(...values);
  const last = isPeakLast ? "" : exactNumber(values.at(-1)!);
  return isNamed ? `${name} ${last}`.trim() : last;
}
