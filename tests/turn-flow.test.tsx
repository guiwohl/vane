import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On, TurnStepChunk } from "claude-code";

import type { ChatFlow } from "../types";
import {
  NO_FLOW,
  NO_PROGRESS,
  isTight,
  progressIn,
  withAnswer,
  withCall,
  withText,
  withWork,
} from "../hooks/rich-chat/messages/turn-flow";
import { palette } from "../hooks/shared/palette";
import { findText } from "./draw-tree";
import type { Node } from "./draw-tree";

const KEPT = 400;
const NOTE = "I will look at the total.";
const ANSWER = "The total is right now.";
const USAGE = null;

describe("turn flow", () => {
  test("the first call of a turn with nothing before it is not tight", () => {
    expect(isTight(progressIn(NO_PROGRESS, "t1"))).toBe(false);
  });

  test("a call after a note and a call after a call are tight", () => {
    const noted = withText(progressIn(NO_PROGRESS, "t1"), "0.0", NOTE);

    expect(isTight(noted)).toBe(true);
    expect(isTight(withCall(progressIn(NO_PROGRESS, "t1")))).toBe(true);
  });

  test("blank text before the first call is no note", () => {
    const blank = withText(progressIn(NO_PROGRESS, "t1"), "0.0", "\n ");

    expect(isTight(blank)).toBe(false);
    expect(withWork(NO_FLOW, blank, "call-1")).toEqual({ notes: [], tightRows: [] });
  });

  test("a new turn forgets the work of the one before", () => {
    const worked = withCall(progressIn(NO_PROGRESS, "t1"));

    expect(isTight(progressIn(worked, "t1"))).toBe(true);
    expect(isTight(progressIn(worked, "t2"))).toBe(false);
  });

  test("only the newest 400 notes and rows are kept", () => {
    const flow = Array.from({ length: KEPT + 1 }, (_, i) => i).reduce<ChatFlow>(
      (current, i) =>
        withWork(current, withText(progressIn(NO_PROGRESS, "t1"), "0.0", `note ${i}`), `call-${i}`),
      NO_FLOW,
    );

    expect(flow.notes).toHaveLength(KEPT);
    expect(flow.tightRows).toHaveLength(KEPT);
    expect(flow.notes[0]).toBe("note 1");
    expect(flow.tightRows.at(-1)).toBe(`call-${KEPT}`);
  });

  test("an answer that repeats an earlier note is a note no more", () => {
    const flow = { notes: [NOTE, "other"], tightRows: ["call-1"] };
    const answered = withText(progressIn(NO_PROGRESS, "t1"), "1.0", NOTE);

    expect(withAnswer(flow, answered)).toEqual({ notes: ["other"], tightRows: ["call-1"] });
  });
});

describe("turn flow from the stream", () => {
  test("a note is muted, the calls after it are tight and the answer stays bright", async ($, on) => {
    const flows = answerWith(on, [
      [
        ...said(0, "I will look ", "at the total."),
        called(1, "a"),
        called(2, "b"),
        stop("tool_use"),
      ],
      [called(0, "c"), stop("tool_use")],
      [...said(0, ANSWER), stop("end_turn")],
    ]);

    const passed = [await step($, 0), await step($, 1), await step($, 2)];

    expect(passed[0]).toHaveLength(5);
    expect(flows.at(-1)).toEqual({ notes: [NOTE], tightRows: ["a", "b", "c"] });
    expect(findText(await reply($, NOTE), NOTE)?.props?.color).toBe(palette.muted);
    expect(findText(await reply($, ANSWER), ANSWER)?.props?.color).toBe(palette.text);
  });

  test("a turn that opens with a call keeps that call apart", async ($, on) => {
    const flows = answerWith(on, [[called(0, "a"), called(1, "b"), stop("tool_use")]]);

    await step($, 0);

    expect(flows.at(-1)).toEqual({ notes: [], tightRows: ["b"] });
  });

  test("a subagent leaves the flow alone", async ($, on) => {
    const flows = answerWith(on, [[...said(0, NOTE), called(1, "a"), stop("tool_use")]]);

    await step($, 0, "scout");

    expect(flows.at(-1)).toBeUndefined();
  });

  test("a drawn note updates when its call arrives", async ($, on) => {
    answerWith(on, [[...said(0, NOTE), called(1, "a"), stop("tool_use")]]);
    const ui = await mountReply($, NOTE);
    expect(findText(await ui.drawn(), NOTE)?.props?.color).toBe(palette.text);

    await step($, 0);

    expect(findText(await ui.drawn(), NOTE)?.props?.color).toBe(palette.muted);
  });
});

function said(index: number, ...pieces: string[]): TurnStepChunk[] {
  return pieces.map((text) => ({ kind: "text", index, text }));
}

function called(index: number, id: string): TurnStepChunk {
  return { kind: "tool", index, id, name: "Read" };
}

function stop(stopReason: "tool_use" | "end_turn"): TurnStepChunk {
  return { kind: "stop", stopReason, usage: USAGE };
}

function answerWith(on: On, responses: TurnStepChunk[][]): ChatFlow[] {
  const flows: ChatFlow[] = [];
  mock.clock(on);
  on("state.set", (_, e, next) => {
    if (e.key === "chatFlow") flows.push(e.value);
    return next(e);
  });
  on("turn.step", async function* (_, e) {
    yield* responses[e.index]!;
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: null,
      usage: null,
    };
  });
  return flows;
}

async function step($: Engine, index: number, agentId?: string): Promise<TurnStepChunk[]> {
  const input = { turnId: "t1", index, model: "m", messageCount: 1 };
  const chunks: TurnStepChunk[] = [];
  const stream = $.turn.step(agentId === undefined ? input : { ...input, agentId });
  for await (const chunk of stream) chunks.push(chunk);
  await stream.result;
  return chunks;
}

function mountReply($: Engine, text: string) {
  return $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "AssistantMessage",
    requestId: text,
    props: { text, isFirstOfReply: true },
    viewport: { columns: 120, rows: 40 },
  });
}

async function reply($: Engine, text: string): Promise<Node> {
  return await (await mountReply($, text)).drawn();
}
