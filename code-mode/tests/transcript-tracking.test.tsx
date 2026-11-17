import { describe, expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On, ToolUseSummary, TurnStepInput } from "claude-code";

import { mountPane, rowWith, runTool, screenOf, stepMain, worldOf } from "./pane-world";

describe("tracking calls from the transcript", () => {
  test("TT1 firing the same step again does not count a call twice", async ($, on) => {
    const world = worldOf(on);
    await runTool($, world, { tool: "Read", file_path: "/work/a.ts" });

    await stepMain($, world);
    await stepMain($, world);

    const pane = await mountPane($);
    const row = rowWith(await screenOf(pane), "Read 1");
    expect(row).toBeDefined();
    expect(rowWith(await screenOf(pane), "Read 2")).toBeUndefined();
  });

  test("TT2 a subagent step records the agent's edit once however often it fires", async ($, on) => {
    const world = worldOf(on);
    const writesOf = captureWrites(on);
    world.messages["agent-1"] = [
      {
        role: "assistant",
        text: "",
        toolUses: [
          {
            tool_use_id: "edit-1",
            tool: "Edit",
            input: { file_path: "/work/b.ts" },
            text: "edited",
          },
        ],
      },
    ];

    for (let step = 0; step < 2; step++) {
      const stream = $.turn.step({
        turnId: "agent-turn",
        index: step,
        model: "sonnet",
        messageCount: 1,
        agentId: "agent-1",
      });
      for await (const _chunk of stream) continue;
    }

    expect(writesOf("agentEdits").at(-1)).toEqual([
      expect.objectContaining({ id: "edit-1", agentId: "agent-1" }),
    ]);
  });

  test("TT3 the main step carries the effort into the status line data", async ($, on) => {
    const world = worldOf(on);
    const writesOf = captureWrites(on);

    await step($, {
      turnId: "t",
      index: 0,
      model: "opus",
      effort: "high",
      messageCount: world.mainMessages.length,
    });

    expect(writesOf("promptInfo").at(-1)).toEqual(expect.objectContaining({ effort: "high" }));
  });

  test("TT4 a step that carries no effort keeps the effort the last step had", async ($, on) => {
    const world = worldOf(on);
    const writesOf = captureWrites(on);
    const base = { turnId: "t", model: "opus", messageCount: world.mainMessages.length };

    await step($, { ...base, index: 0, effort: "high" });
    await step($, { ...base, index: 1 });

    expect(writesOf("promptInfo").at(-1)).toEqual(expect.objectContaining({ effort: "high" }));
  });

  test("TT5 sixty calls arriving in one step are all recorded and the last fifty are kept", async ($, on) => {
    const world = worldOf(on);
    const writesOf = captureWrites(on);
    world.mainMessages.push({
      role: "assistant",
      text: "",
      toolUses: Array.from({ length: BURST }, (_unused, index): ToolUseSummary => ({
        tool_use_id: `burst-${index}`,
        tool: "Read",
        input: { file_path: `/work/${index}.ts` },
        text: "ok",
      })),
    });

    await step($, { turnId: "t", index: 0, model: "opus", messageCount: 1 });

    expect(writesOf("activity").at(-1)).toHaveLength(BURST);
    expect(writesOf("calls").at(-1)).toHaveLength(KEPT_CALLS_IN_ATOM);
    expect(writesOf("calls").at(-1)).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: `burst-${BURST - 1}` })]),
    );
  });
});

const BURST = 60;
const KEPT_CALLS_IN_ATOM = 50;

async function step($: Engine, input: TurnStepInput): Promise<void> {
  for await (const _chunk of $.turn.step(input)) continue;
}

function captureWrites(on: On): (key: string) => unknown[] {
  const written = new Map<string, unknown[]>();
  on("state.set", (_$, e, next) => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (e.plugin === "vane-code-mode") written.set(e.key, [...(written.get(e.key) ?? []), e.value]);
    return next(e);
  });
  return (key) => written.get(key) ?? [];
}
