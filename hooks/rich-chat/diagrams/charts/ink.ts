export type ChartInk = {
  text: string | undefined;
  strong: string | undefined;
  quiet: string;
  grid: string;
  hues: readonly string[];
};

export function seriesColor(ink: ChartInk, at: number, count: number): string | undefined {
  return count === 1 ? ink.strong : (ink.hues[at] ?? ink.quiet);
}

export function barColor(ink: ChartInk, isPeak: boolean): string | undefined {
  return isPeak ? ink.strong : ink.quiet;
}
