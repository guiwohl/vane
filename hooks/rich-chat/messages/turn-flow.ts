import type { ChatFlow } from "../../../types";

type SaidText = { block: string; text: string };

export type TurnProgress = { turnId: string; said: SaidText[]; hasCalled: boolean };

const KEPT_ENTRIES = 400;

export const NO_FLOW: ChatFlow = { notes: [], tightRows: [] };
export const NO_PROGRESS: TurnProgress = { turnId: "", said: [], hasCalled: false };

export function progressIn(progress: TurnProgress, turnId: string): TurnProgress {
  return progress.turnId === turnId ? progress : { ...NO_PROGRESS, turnId };
}

export function withText(progress: TurnProgress, block: string, piece: string): TurnProgress {
  const last = progress.said.at(-1);
  if (last?.block !== block)
    return { ...progress, said: [...progress.said, { block, text: piece }] };
  return {
    ...progress,
    said: [...progress.said.slice(0, -1), { block, text: last.text + piece }],
  };
}

export function withCall(progress: TurnProgress): TurnProgress {
  return { ...progress, said: [], hasCalled: true };
}

export function isTight(progress: TurnProgress): boolean {
  return progress.hasCalled || textsOf(progress).length > 0;
}

export function withWork(flow: ChatFlow, progress: TurnProgress, callId: string): ChatFlow {
  return {
    notes: newest(flow.notes, textsOf(progress)),
    tightRows: newest(flow.tightRows, isTight(progress) ? [callId] : []),
  };
}

export function withAnswer(flow: ChatFlow, progress: TurnProgress): ChatFlow {
  const answers = new Set(textsOf(progress));
  if (!flow.notes.some((note) => answers.has(note))) return flow;
  return { ...flow, notes: flow.notes.filter((note) => !answers.has(note)) };
}

function textsOf({ said }: TurnProgress): string[] {
  return said.map(({ text }) => text.trim()).filter((text) => text !== "");
}

function newest(kept: string[], added: string[]): string[] {
  return [...new Set([...kept, ...added])].slice(-KEPT_ENTRIES);
}
