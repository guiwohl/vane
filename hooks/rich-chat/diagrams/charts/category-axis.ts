import { clipEnd, displayWidth } from "../../../shared/text-width";
import type { Grid } from "./grid";
import { blankGrid, writeCentred } from "./grid";
import type { ChartInk } from "./ink";

export type AxisLabel = { centre: number; text: string };

type AxisSpec = { labels: AxisLabel[]; title: string; columns: number; ink: ChartInk };

const LABEL_GAP = 2;
const LONGEST_SHARE = 0.5;

export function categoryAxis({ labels, title, columns, ink }: AxisSpec): Grid {
  const longest = Math.floor(columns * LONGEST_SHARE);
  const texts = labels.map((label) => ({ ...label, text: clipEnd(label.text, longest) }));
  const axis = blankGrid(columns, title === "" ? 1 : 2);
  for (const { centre, text } of thinned(texts))
    writeCentred(axis, centre, 0, text, { color: ink.text });
  if (title !== "" && labels.length > 0) {
    const middle = (labels[0]!.centre + labels.at(-1)!.centre) / 2;
    writeCentred(axis, middle, 1, clipEnd(title, columns), { color: ink.quiet });
  }
  return axis;
}

function thinned(labels: AxisLabel[]): AxisLabel[] {
  const [first, second] = labels;
  if (first === undefined || second === undefined) return labels;
  const spacing = second.centre - first.centre;
  const widest = Math.max(...labels.map(({ text }) => displayWidth(text)));
  if (widest < spacing) return labels;
  const every = Math.ceil((widest + LABEL_GAP) / spacing);
  return labels.filter((_, i) => i % every === 0);
}
