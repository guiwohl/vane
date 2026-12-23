export const TEXT_COLUMN = 2;

const RIGHT_GUTTER = 3;
const MIN_WIDTH = 20;
const ASSUMED_COLUMNS = 100;
const READABLE_WIDTH = 100;

type Placed = { viewport?: { columns: number } };

export function columnsOf(e: Placed): number {
  return e.viewport?.columns ?? ASSUMED_COLUMNS;
}

export function contentWidth(columns: number): number {
  return Math.max(MIN_WIDTH, columns - TEXT_COLUMN - RIGHT_GUTTER);
}

export function proseWidth(available: number): number {
  return Math.min(READABLE_WIDTH, available);
}
