const RELATION =
  /^\s*(\[\*\]|[\w.~-]+)\s*(?:"[^"]*"\s*)?([<|}{o*][-.|{}o<>*]*[-.]{2}[-.|{}o<>*]*|[-.]{2}[-.|{}o<>*]*)\s*(?:"[^"]*"\s*)?(\[\*\]|[\w.~-]+)\s*(?::\s*(.*?))?\s*$/;
const STATE_ALIAS = /^\s*state\s+"([^"]+)"\s+as\s+(\S+)/;
const POINT = "[*]";
const POINTS_LEFT = /^(?:<|\*|o(?!\|))/;
const INHERITANCE = /<\||\|>/;
const COMPOSITION = "*";
const QUOTES = /^"(.*)"$/;

type RelationKind = "state" | "class" | "er";

const RELATION_HEADERS: Record<RelationKind, RegExp> = {
  state: /^\s*stateDiagram/,
  class: /^\s*classDiagram/,
  er: /^\s*erDiagram/,
};

export function relationLines(source: string): string[] {
  const kinds = Object.keys(RELATION_HEADERS) as RelationKind[];
  const kind = kinds.find((candidate) => RELATION_HEADERS[candidate].test(source));
  if (kind === undefined) return [];
  const lines = source.split("\n").slice(1);
  const aliases = new Map(
    lines.flatMap((line): [string, string][] => {
      const [, name, id] = STATE_ALIAS.exec(line) ?? [];
      return name !== undefined && id !== undefined ? [[id, name]] : [];
    }),
  );
  return lines.flatMap((line) => relationLine(line, kind, aliases));
}

function relationLine(line: string, kind: RelationKind, aliases: Map<string, string>): string[] {
  const [, left, link, right, label = ""] = RELATION.exec(line) ?? [];
  if (left === undefined || link === undefined || right === undefined) return [];
  const nameOf = (id: string) => aliases.get(id) ?? id;
  const start = left === POINT ? "start" : nameOf(left);
  const end = right === POINT ? "end" : nameOf(right);
  const isFlipped = kind === "class" && INHERITANCE.test(link) && POINTS_LEFT.test(link);
  const pair = isFlipped ? `${end} → ${start}` : `${start} → ${end}`;
  const meaning = label.replace(QUOTES, "$1") || (kind === "class" ? classMeaning(link) : "");
  return [meaning === "" ? pair : `${pair}: ${meaning}`];
}

function classMeaning(link: string): string {
  if (INHERITANCE.test(link)) return "extends";
  return link.includes(COMPOSITION) ? "contains" : "";
}
