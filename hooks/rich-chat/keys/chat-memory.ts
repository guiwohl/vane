import type { ChatRow } from "./previous-message";

const ROWS_KEPT = 4096;

type Visibility = object | null | undefined;

export type ToolRow = { openId: string; requestId: string };

let chatRows: ChatRow[] = [];
const shownMessages = new Set<string>();
const shownToolRows = new Set<string>();
const groupRows = new Map<string, ToolRow>();

export function knownRows(): readonly ChatRow[] {
  return chatRows;
}

export function unreadRange(): { after: string } | { last: number } {
  const newest = chatRows.at(-1);
  return newest === undefined ? { last: ROWS_KEPT } : { after: newest.id };
}

export function addRows(rows: readonly ChatRow[]): void {
  chatRows = [...chatRows, ...rows].slice(-ROWS_KEPT);
}

export function forgetRows(): void {
  chatRows = [];
}

export function noteMessage(requestId: string, onScreen: Visibility): void {
  mark(shownMessages, requestId, onScreen);
}

export function noteToolRow(requestId: string, onScreen: Visibility): void {
  mark(shownToolRows, requestId, onScreen);
}

export function isToolRowShown(requestId: string): boolean {
  return shownToolRows.has(requestId);
}

export function noteGroup(requestId: string, callIds: readonly string[]): void {
  const [openId] = callIds;
  if (openId === undefined) return;
  for (const callId of callIds) groupRows.set(callId, { openId, requestId });
}

export function shownMessageIds(): string[] {
  return [...shownMessages];
}

export function toolRowOf(callId: string): ToolRow {
  return groupRows.get(callId) ?? { openId: callId, requestId: callId };
}

function mark(shown: Set<string>, requestId: string, onScreen: Visibility): void {
  shown.delete(requestId);
  if (onScreen) shown.add(requestId);
}
