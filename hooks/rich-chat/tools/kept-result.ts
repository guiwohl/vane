const KEPT_CHARS = 20_000;
const UNSHOWN_KEYS = new Set(["originalFile", "base64", "gitDiff"]);

export function clippedText(text: string): string {
  if (text.length <= KEPT_CHARS) return text;
  return `${text.slice(0, KEPT_CHARS)}\n… ${text.length - KEPT_CHARS} more characters not kept`;
}

export function keptResult(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "string") return clippedText(value);
  if (Array.isArray(value)) return value.map(keptResult);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, field]) => field !== undefined && !UNSHOWN_KEYS.has(key))
      .map(([key, field]) => [key, keptResult(field)]),
  );
}
