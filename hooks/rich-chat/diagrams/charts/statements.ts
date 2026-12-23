const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const LIST_ITEM = /\s*(?:"([^"]*)"|([^,"]*))\s*(?:,|$)/y;
const SKIPPED_STATEMENT = /^(?:%%|accTitle\b|accDescr\b)/;

export function statementsOf(source: string): string[] {
  return source
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !SKIPPED_STATEMENT.test(line));
}

export function unquoted(text: string): string {
  return text.trim().replace(/^"(.*)"$/, "$1");
}

export function numberFrom(text: string): number | undefined {
  return NUMBER.test(text) ? Number(text) : undefined;
}

export function listItems(text: string): string[] | undefined {
  const items: string[] = [];
  LIST_ITEM.lastIndex = 0;
  while (LIST_ITEM.lastIndex < text.length) {
    const match = LIST_ITEM.exec(text);
    if (match === null) return undefined;
    items.push(match[1] ?? match[2]!.trim());
  }
  return items;
}
