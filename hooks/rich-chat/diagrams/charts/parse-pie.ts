import type { PieChart, Slice } from "./model";
import { numberFrom, statementsOf, unquoted } from "./statements";

const HEADER = /^pie\b\s*(showData\b)?\s*(?:title\s+(.+))?$/;
const TITLE = /^title\s+(.+)$/;
const SHOW_DATA = "showData";
const SLICE = /^"([^"]*)"\s*:\s*(\S+)$/;

export function parsePie(source: string): PieChart | undefined {
  const [head = "", ...statements] = statementsOf(source);
  const header = HEADER.exec(head);
  if (header === null) return undefined;
  let title = unquoted(header[2] ?? "");
  let showsValues = header[1] !== undefined;
  const slices: Slice[] = [];
  for (const statement of statements) {
    const titled = TITLE.exec(statement)?.[1];
    if (titled !== undefined) {
      title = unquoted(titled);
      continue;
    }
    if (statement === SHOW_DATA) {
      showsValues = true;
      continue;
    }
    const slice = sliceFrom(statement);
    if (slice === undefined) return undefined;
    slices.push(slice);
  }
  if (!slices.some(({ value }) => value > 0)) return undefined;
  return { kind: "pie", title, showsValues, slices: slices.sort((a, b) => b.value - a.value) };
}

function sliceFrom(statement: string): Slice | undefined {
  const [, label, text = ""] = SLICE.exec(statement) ?? [];
  const value = numberFrom(text);
  if (label === undefined || value === undefined || value < 0) return undefined;
  return { label, value };
}
