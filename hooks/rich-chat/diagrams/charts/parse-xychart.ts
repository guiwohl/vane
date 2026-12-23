import type { NumberRange, Series, XyChart } from "./model";
import { exactNumber, roundToHundredths } from "./numbers";
import { listItems, numberFrom, statementsOf, unquoted } from "./statements";

const HEADER = /^xychart(?:-beta)?(?:\s+(horizontal|vertical))?$/;
const TITLE = /^title\s+(.+)$/;
const AXIS =
  /^([xy])-axis\s*(?:"([^"]*)"|([^"[\]]*?))\s*(?:\[(.*)\]|([+-]?[\d.]+)\s*-->\s*([+-]?[\d.]+))?$/;
const SERIES = /^(bar|line)\b\s*(?:"([^"]*)"|([^[]*?))\s*\[(.*)\]$/;
const KIND_NAMES = { bar: "Bar", line: "Line" } as const;

type Axis = { title: string; categories: string[]; range: NumberRange | undefined };
type Plot = { kind: Series["kind"]; name: string; values: number[] };

const EMPTY_AXIS: Axis = { title: "", categories: [], range: undefined };

export function parseXyChart(source: string): XyChart | undefined {
  const [head = "", ...statements] = statementsOf(source);
  const header = HEADER.exec(head);
  if (header === null) return undefined;
  let title = "";
  const axes = { x: EMPTY_AXIS, y: EMPTY_AXIS };
  const plots: Plot[] = [];
  for (const statement of statements) {
    const titled = TITLE.exec(statement)?.[1];
    if (titled !== undefined) {
      title = unquoted(titled);
      continue;
    }
    const axis = axisFrom(statement);
    if (axis !== undefined) {
      axes[axis.side] = axis;
      continue;
    }
    const plot = plotFrom(statement);
    if (plot === undefined) return undefined;
    plots.push(plot);
  }
  const series = named(withoutEchoes(plots));
  if (series.length === 0) return undefined;
  return {
    kind: "xy",
    title,
    unit: axes.y.title,
    xTitle: axes.x.title,
    categories: categoriesOf(axes.x, series),
    xRange: axes.x.range,
    yRange: axes.y.range,
    isHorizontal: header[1] === "horizontal",
    series,
  };
}

function axisFrom(statement: string): (Axis & { side: "x" | "y" }) | undefined {
  const match = AXIS.exec(statement);
  if (match === null) return undefined;
  const [, side, quoted, bare = "", list, from, to] = match;
  const categories = list === undefined ? [] : listItems(list);
  if (categories === undefined) return undefined;
  return {
    side: side as "x" | "y",
    title: quoted ?? bare,
    categories,
    range: rangeFrom(from, to),
  };
}

function rangeFrom(from: string | undefined, to: string | undefined): NumberRange | undefined {
  const low = numberFrom(from ?? "");
  const high = numberFrom(to ?? "");
  if (low === undefined || high === undefined || high <= low) return undefined;
  return { from: low, to: high };
}

function plotFrom(statement: string): Plot | undefined {
  const match = SERIES.exec(statement);
  if (match === null) return undefined;
  const [, kind, quoted, bare = "", list = ""] = match;
  const values = listItems(list)?.map(numberFrom);
  if (values === undefined || values.length === 0) return undefined;
  if (values.some((value) => value === undefined)) return undefined;
  return { kind: kind as Plot["kind"], name: quoted ?? bare, values: values as number[] };
}

function withoutEchoes(plots: Plot[]): Plot[] {
  const bars = new Set(plots.flatMap((plot) => (plot.kind === "bar" ? [plot.values.join()] : [])));
  return plots.filter(
    ({ kind, name, values }) => kind === "bar" || name !== "" || !bars.has(values.join()),
  );
}

function named(plots: Plot[]): Series[] {
  return plots.map((plot, at) => {
    if (plot.name !== "") return { ...plot, isNamed: true };
    const siblings = plots.filter(({ kind }) => kind === plot.kind);
    const position = plots.slice(0, at + 1).filter(({ kind }) => kind === plot.kind).length;
    const name = KIND_NAMES[plot.kind];
    return { ...plot, name: siblings.length === 1 ? name : `${name} ${position}`, isNamed: false };
  });
}

function categoriesOf({ categories, range }: Axis, series: Series[]): string[] {
  const count = Math.max(categories.length, ...series.map(({ values }) => values.length));
  if (range === undefined)
    return Array.from({ length: count }, (_, i) => categories[i] ?? String(i + 1));
  const step = count === 1 ? 0 : (range.to - range.from) / (count - 1);
  return Array.from({ length: count }, (_, i) =>
    exactNumber(roundToHundredths(range.from + i * step)),
  );
}
