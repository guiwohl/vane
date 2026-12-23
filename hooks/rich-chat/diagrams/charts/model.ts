export type Series = {
  kind: "bar" | "line";
  name: string;
  isNamed: boolean;
  values: number[];
};

export type NumberRange = { from: number; to: number };

export type XyChart = {
  kind: "xy";
  title: string;
  unit: string;
  xTitle: string;
  categories: string[];
  xRange: NumberRange | undefined;
  yRange: NumberRange | undefined;
  isHorizontal: boolean;
  series: Series[];
};

export type Slice = { label: string; value: number };

export type PieChart = { kind: "pie"; title: string; showsValues: boolean; slices: Slice[] };

export type Chart = XyChart | PieChart;

export function valuesOf(series: Series[]): number[] {
  return series.flatMap(({ values }) => values);
}
