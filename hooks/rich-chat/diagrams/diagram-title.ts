const FRONT_MATTER = /^\s*---[ \t]*\n([\s\S]*?)\n\s*---[ \t]*(?:\n|$)/;
const FRONT_MATTER_TITLE = /^\s*title:\s*(.+?)\s*$/m;
const LEADING_COMMENTS = /^(\s*%%[^\n]*\n)+/;
const SEQUENCE_HEADER = /^\s*sequenceDiagram\b/;
const SEQUENCE_TITLE = /^[ \t]*title(?::|[ \t])[ \t]*(.+?)[ \t]*(?:\n|$)/m;
const QUOTES = /^(["'])(.*)\1$/;

type TitledSource = { title: string; body: string };

export function titledSource(source: string): TitledSource {
  const front = FRONT_MATTER.exec(source);
  const title = FRONT_MATTER_TITLE.exec(front?.[1] ?? "")?.[1] ?? "";
  const body = source.slice(front?.[0].length ?? 0).replace(LEADING_COMMENTS, "");
  if (!SEQUENCE_HEADER.test(body)) return { title: withoutQuotes(title), body };
  const spoken = SEQUENCE_TITLE.exec(body)?.[1] ?? title;
  return { title: withoutQuotes(spoken), body: body.replace(SEQUENCE_TITLE, "") };
}

function withoutQuotes(text: string): string {
  return text.replace(QUOTES, "$2");
}
