import type { SessionMessage } from "claude-code";

const ENGINE_TEXT =
  /^\s*(<[a-z]+-[a-z-]+[\s>]|\[Request interrupted|Another Claude session sent|This session is being continued)/;

type SpokenMessage = Readonly<Pick<SessionMessage, "role" | "text" | "uuid">>;

export type ChatRow = { id: string; kind: "owner" | "reply" | "unspoken" };

export function chatRow({ uuid = "", role, text }: SpokenMessage): ChatRow {
  if (text.trim() === "") return { id: uuid, kind: "unspoken" };
  if (role === "assistant") return { id: uuid, kind: "reply" };
  return { id: uuid, kind: ENGINE_TEXT.test(text) ? "unspoken" : "owner" };
}

export function ownerMessagesAbove(
  rows: readonly ChatRow[],
  shownIds: readonly string[],
): string[] {
  return rows
    .slice(0, topOfScreen(rows, shownIds))
    .filter((row) => row.kind === "owner")
    .map((row) => row.id)
    .reverse();
}

function topOfScreen(rows: readonly ChatRow[], shownIds: readonly string[]): number {
  const shown = new Set(shownIds);
  const lastReported = rows.findIndex((row) => row.id === shownIds.at(-1));
  let top = lastReported === -1 ? rows.length : lastReported;
  for (let index = top - 1; index >= 0; index -= 1) {
    const { id, kind } = rows[index]!;
    if (shown.has(id)) top = index;
    else if (kind !== "unspoken") return top;
  }
  return top;
}
