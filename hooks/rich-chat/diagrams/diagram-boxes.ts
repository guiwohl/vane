export type Rect = { top: number; left: number; bottom: number; right: number };

const TOP_LEFT = /[┌╭(]/;
const TOP_EDGE = /[─┬┴┼▲▼]/;
const TOP_RIGHT = /[┐╮)]/;
const LEFT_EDGE = /[│├┤┼►◄]/;
const BOTTOM_LEFT = /[└╰(]/;
const BOTTOM_RIGHT = /[┘╯)]/;

export function findRects(grid: string[][]): Rect[] {
  return grid.flatMap((row, top) =>
    row.flatMap((char, left) => {
      const rect = TOP_LEFT.test(char) ? rectFrom(grid, top, left) : undefined;
      return rect === undefined ? [] : [rect];
    }),
  );
}

export function isInside(inner: Rect, outer: Rect): boolean {
  return (
    inner.top > outer.top &&
    inner.bottom < outer.bottom &&
    inner.left > outer.left &&
    inner.right < outer.right
  );
}

function rectFrom(grid: string[][], top: number, left: number): Rect | undefined {
  const cell = (y: number, x: number) => grid[y]?.[x] ?? "";
  let right = left + 1;
  while (TOP_EDGE.test(cell(top, right))) right++;
  if (right === left + 1 || !TOP_RIGHT.test(cell(top, right))) return undefined;
  let bottom = top + 1;
  while (LEFT_EDGE.test(cell(bottom, left))) bottom++;
  if (!BOTTOM_LEFT.test(cell(bottom, left)) || !BOTTOM_RIGHT.test(cell(bottom, right)))
    return undefined;
  return { top, left, bottom, right };
}
