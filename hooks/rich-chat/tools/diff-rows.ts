import type { Hunk } from "./file-changes";
import { printable } from "./printable";

type Sign = " " | "−" | "+";

export type DiffLine = { number: number; sign: Sign; text: string };

export type DiffRow =
  { kind: "gap" } | { kind: "pair"; left: DiffLine | null; right: DiffLine | null };

type NumberedHunk = { removed: DiffLine[]; added: DiffLine[]; rows: DiffRow[] };

const NO_NEWLINE_MARK = "\\";

export function sideBySideRows(hunks: Hunk[]): DiffRow[] {
  return hunks.flatMap((hunk, index): DiffRow[] =>
    index === 0 ? pairedRows(hunk) : [{ kind: "gap" }, ...pairedRows(hunk)],
  );
}

export function unifiedRows(hunks: Hunk[]): (DiffLine | null)[] {
  return hunks.flatMap((hunk, index) => {
    const lines = numberedLines(hunk).map(({ line }) => line);
    return index === 0 ? lines : [null, ...lines];
  });
}

export function isOneSided(hunks: Hunk[]): boolean {
  const signs = new Set(hunks.flatMap((hunk) => hunk.lines.map((line) => line.charAt(0))));
  return signs.size <= 1;
}

function pairedRows(hunk: Hunk): DiffRow[] {
  const state: NumberedHunk = { removed: [], added: [], rows: [] };
  for (const { line, oldNumber } of numberedLines(hunk)) {
    if (line.sign === "−") {
      if (state.added.length > 0) flushChanges(state);
      state.removed.push(line);
      continue;
    }
    if (line.sign === "+") {
      state.added.push(line);
      continue;
    }
    flushChanges(state);
    state.rows.push({ kind: "pair", left: { ...line, number: oldNumber }, right: line });
  }
  flushChanges(state);
  return state.rows;
}

function flushChanges(state: NumberedHunk): void {
  const count = Math.max(state.removed.length, state.added.length);
  for (let index = 0; index < count; index++)
    state.rows.push({
      kind: "pair",
      left: state.removed[index] ?? null,
      right: state.added[index] ?? null,
    });
  state.removed = [];
  state.added = [];
}

function numberedLines(hunk: Hunk): { line: DiffLine; oldNumber: number }[] {
  let oldNumber = hunk.oldStart;
  let newNumber = hunk.newStart;
  return hunk.lines
    .filter((line) => !line.startsWith(NO_NEWLINE_MARK))
    .map((raw) => {
      const text = printable(raw.slice(1));
      if (raw.startsWith("-")) {
        const number = oldNumber++;
        return { line: { number, sign: "−", text }, oldNumber: number };
      }
      if (raw.startsWith("+")) return { line: { number: newNumber++, sign: "+", text }, oldNumber };
      return { line: { number: newNumber++, sign: " ", text }, oldNumber: oldNumber++ };
    });
}
