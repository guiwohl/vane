import type { ReplyLook } from "../markdown/reply-look";
import type { Rect } from "./diagram-boxes";
import { findRects, isInside } from "./diagram-boxes";
import type { InkRun, InkStyle } from "./ink-run";
import { isSameStyle } from "./ink-run";

type StyleGrid = (InkStyle | undefined)[][];

const ARROW = /[►◄▲▼]/;
const LIST_ARROW = "→";
const LINE_ART = /[─-╿◇·]/;
const BAR = "█";
const LETTER = /[^\s─-╿]/;

export function artRows(art: string, look: ReplyLook): InkRun[][] {
  const grid = art.split("\n").map((line) => [...line]);
  const boxes = boxStyles(grid, look);
  return grid.map((row, y) =>
    runsOf(row, (char, x) => {
      if (ARROW.test(char)) return { color: look.accent };
      return boxes[y]![x] ?? { color: edgeColor(char, look) };
    }),
  );
}

export function listRows(lines: string[], look: ReplyLook): InkRun[][] {
  return lines.map((line) =>
    runsOf([...line], (char) => ({ color: char === LIST_ARROW ? look.accent : look.prose })),
  );
}

function edgeColor(char: string, look: ReplyLook): string | undefined {
  if (char === BAR) return look.accent;
  return LINE_ART.test(char) ? look.muted : look.prose;
}

function runsOf(chars: string[], styleAt: (char: string, x: number) => InkStyle): InkRun[] {
  const runs: InkRun[] = [];
  chars.forEach((char, x) => {
    const style = styleAt(char, x);
    const last = runs.at(-1);
    if (last !== undefined && isSameStyle(last, style)) last.text += char;
    else runs.push({ text: char, ...style });
  });
  return runs;
}

function boxStyles(grid: string[][], look: ReplyLook): StyleGrid {
  const styles: StyleGrid = grid.map((row) => row.map(() => undefined));
  const rects = findRects(grid);
  const frames = rects.filter((outer) => rects.some((inner) => isInside(inner, outer)));
  for (const rect of frames) paintBorder(styles, rect, { color: look.rule });
  for (const rect of rects) if (!frames.includes(rect)) paintNode(grid, styles, rect, look);
  return styles;
}

function paintNode(grid: string[][], styles: StyleGrid, rect: Rect, look: ReplyLook): void {
  paintBorder(styles, rect, { color: look.hues[0] });
  let isName = true;
  for (let y = rect.top + 1; y < rect.bottom; y++) {
    const inside = grid[y]!.slice(rect.left + 1, rect.right);
    const hasText = inside.some((char) => LETTER.test(char));
    if (!hasText && inside.includes("─")) isName = false;
    inside.forEach((char, i) => {
      const isDivider = LINE_ART.test(char);
      styles[y]![rect.left + 1 + i] = isDivider
        ? { color: look.rule }
        : { color: look.prose, isBold: isName };
    });
  }
}

function paintBorder(styles: StyleGrid, rect: Rect, style: InkStyle): void {
  for (let x = rect.left; x <= rect.right; x++) {
    styles[rect.top]![x] = style;
    styles[rect.bottom]![x] = style;
  }
  for (let y = rect.top; y <= rect.bottom; y++) {
    styles[y]![rect.left] = style;
    styles[y]![rect.right] = style;
  }
}
