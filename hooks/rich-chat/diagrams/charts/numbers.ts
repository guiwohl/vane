const THOUSANDS_GAP = /\B(?=(\d{3})+$)/g;
const COMPACT_FROM = 10_000;
const COMPACT_UNITS = [
  { size: 1_000_000_000, suffix: "B" },
  { size: 1_000_000, suffix: "M" },
  { size: 1_000, suffix: "k" },
] as const;
const SIGNIFICANT_DIGITS = 12;
const HUNDREDTHS = 100;

export function withoutFloatNoise(value: number): number {
  return Number(value.toPrecision(SIGNIFICANT_DIGITS));
}

export function roundToHundredths(value: number): number {
  return Math.round(value * HUNDREDTHS) / HUNDREDTHS;
}

export function exactNumber(value: number): string {
  const [whole = "", decimals] = String(value).split(".");
  const grouped = whole.replace(THOUSANDS_GAP, ",");
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

export function tickLabels(ticks: number[]): string[] {
  const largest = Math.max(...ticks.map(Math.abs));
  const unit =
    largest < COMPACT_FROM ? undefined : COMPACT_UNITS.find(({ size }) => largest >= size);
  const scaled = ticks.map((tick) => withoutFloatNoise(tick / (unit?.size ?? 1)));
  const decimals = Math.max(...scaled.map(decimalsOf));
  return scaled.map((tick) =>
    tick === 0 ? "0" : `${exactFixed(tick, decimals)}${unit?.suffix ?? ""}`,
  );
}

function exactFixed(value: number, decimals: number): string {
  const [whole = "", rest] = value.toFixed(decimals).split(".");
  const grouped = whole.replace(THOUSANDS_GAP, ",");
  return rest === undefined ? grouped : `${grouped}.${rest}`;
}

function decimalsOf(value: number): number {
  return String(value).split(".")[1]?.length ?? 0;
}
