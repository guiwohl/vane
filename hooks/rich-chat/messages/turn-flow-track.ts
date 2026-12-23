import { atom, update } from "claude-code";
import type { On } from "claude-code";

import {
  NO_FLOW,
  NO_PROGRESS,
  progressIn,
  withAnswer,
  withCall,
  withText,
  withWork,
} from "./turn-flow";

const chatFlowAtom = atom({ plugin: "vane", key: "chatFlow" } as const, NO_FLOW);

export function trackTurnFlow(on: On): void {
  let progress = NO_PROGRESS;

  on("turn.step", async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e);
    progress = progressIn(progress, e.turnId);
    const writes: Promise<unknown>[] = [];
    const response = next(e);
    for await (const chunk of response) {
      if (chunk.kind === "text")
        progress = withText(progress, `${e.index}.${chunk.index}`, chunk.text);
      if (chunk.kind === "tool") {
        const before = progress;
        progress = withCall(before);
        writes.push(update($, chatFlowAtom, (flow) => withWork(flow, before, chunk.id)));
      }
      yield chunk;
    }
    const answered = progress;
    if (answered.said.length > 0)
      writes.push(update($, chatFlowAtom, (flow) => withAnswer(flow, answered)));
    await Promise.all(writes);
    return response.result;
  });
}
