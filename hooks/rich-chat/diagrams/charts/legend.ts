import { displayWidth } from "../../../shared/text-width";
import type { InkRun } from "../ink-run";
import { FULL_BLOCK } from "./blocks";
import { markerOf } from "./curve-layer";
import type { ChartInk } from "./ink";
import { seriesColor } from "./ink";
import type { Series } from "./model";

const ENTRY_GAP = "   ";
const ORDER_NOTE = "bars left to right";

type Entry = { glyph: string; name: string; color: string | undefined };

export function legendRows(series: Series[], width: number, ink: ChartInk): InkRun[][] {
  if (series.length < 2) return [];
  const rows: InkRun[][] = [];
  let used = Infinity;
  for (const { glyph, name, color } of series.map((one, i) =>
    entryOf(one, i, series.length, ink),
  )) {
    const cells = displayWidth(`${glyph} ${name}`);
    const startsRow = used + ENTRY_GAP.length + cells > width;
    if (startsRow) rows.push([]);
    const gap = startsRow ? "" : ENTRY_GAP;
    rows.at(-1)!.push({ text: `${gap}${glyph}`, color }, { text: ` ${name}`, color: ink.text });
    used = startsRow ? cells : used + ENTRY_GAP.length + cells;
  }
  const hasSeveralBars = series.filter(({ kind }) => kind === "bar").length > 1;
  if (!hasSeveralBars) return rows;
  const note = { text: `${ENTRY_GAP}${ORDER_NOTE}`, color: ink.quiet };
  if (used + note.text.length <= width) rows.at(-1)!.push(note);
  else rows.push([{ text: ORDER_NOTE, color: ink.quiet }]);
  return rows;
}

function entryOf({ kind, name }: Series, at: number, count: number, ink: ChartInk): Entry {
  return {
    glyph: kind === "bar" ? FULL_BLOCK : markerOf(at),
    name,
    color: seriesColor(ink, at, count),
  };
}
