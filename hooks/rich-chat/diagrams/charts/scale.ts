import type { NumberRange, XyChart } from "./model";
import { valuesOf } from "./model";
import { withoutFloatNoise } from "./numbers";

export type Scale = { low: number; high: number; ticks: number[] };

const IDEAL_INTERVALS = 4;
const FEWEST_INTERVALS = 3;
const MOST_INTERVALS = 6;
const ROUND_STEPS = [0.5, 1, 2, 2.5, 5, 10] as const;
const DECADE = 10;
const ZERO_PULL = 0.5;
const FLAT_SPREAD = 1;

export function roundScale({ from, to }: NumberRange): Scale {
  const span = to > from ? to - from : FLAT_SPREAD;
  const magnitude = DECADE ** Math.floor(Math.log10(span / IDEAL_INTERVALS));
  const candidates = ROUND_STEPS.map((round) => ladderOf(from, from + span, round * magnitude));
  const readable = candidates.filter(
    ({ intervals }) => intervals >= FEWEST_INTERVALS && intervals <= MOST_INTERVALS,
  );
  const { first, step, intervals } = (readable.length > 0 ? readable : candidates).reduce(tighter);
  const ticks = Array.from({ length: intervals + 1 }, (_, i) =>
    withoutFloatNoise((first + i) * step),
  );
  return { low: ticks[0]!, high: ticks.at(-1)!, ticks };
}

type Ladder = { first: number; step: number; intervals: number };

function ladderOf(from: number, to: number, step: number): Ladder {
  const first = Math.floor(withoutFloatNoise(from / step));
  const last = Math.max(first + 1, Math.ceil(withoutFloatNoise(to / step)));
  return { first, step, intervals: last - first };
}

function tighter(best: Ladder, next: Ladder): Ladder {
  const waste = withoutFloatNoise(next.step * next.intervals - best.step * best.intervals);
  if (waste !== 0) return waste < 0 ? next : best;
  return distanceFromIdeal(next) < distanceFromIdeal(best) ? next : best;
}

function distanceFromIdeal({ intervals }: Ladder): number {
  return Math.abs(intervals - IDEAL_INTERVALS);
}

export function fractionOf(scale: Scale, value: number): number {
  return (value - scale.low) / (scale.high - scale.low);
}

export function valueScale(chart: XyChart): Scale {
  const values = valuesOf(chart.series);
  const lowest = Math.min(...values);
  const highest = Math.max(...values, chart.yRange?.to ?? -Infinity);
  const hasBars = chart.series.some(({ kind }) => kind === "bar");
  if (hasBars) return roundScale({ from: Math.min(0, lowest), to: Math.max(0, highest) });
  if (lowest === highest && chart.yRange === undefined)
    return roundScale({ from: Math.min(0, lowest), to: Math.max(0, highest) });
  return roundScale({ from: curveFloor(lowest, highest, chart.yRange), to: highest });
}

function curveFloor(lowest: number, highest: number, asked: NumberRange | undefined): number {
  if (asked !== undefined) return Math.min(asked.from, lowest);
  const isNearZero = lowest > 0 && lowest < highest * ZERO_PULL;
  return isNearZero ? 0 : lowest;
}
