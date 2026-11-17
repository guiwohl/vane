import { describe, expect, mock, test } from "claude-code/testing";
import type {
  AgentInfo,
  On,
  SessionMeasureInput,
  SessionMessage,
  SessionUsage,
  TurnStepResult,
  TurnUsage,
} from "claude-code";
import type { Engine, MockClock } from "claude-code/testing";

import type { AgentNode, AgentTree } from "../hooks/agents-model";

const FLUSH_MS = 300;
const START = 1_000;
const SESSION_DIRECTORY = "/work";
const SUBAGENT = "agent-1";
const SECOND_SUBAGENT = "agent-2";
const STEP_USAGE: TurnUsage = {
  model: "claude-opus-step",
  input_tokens: 100,
  output_tokens: 50,
  cache_read_input_tokens: 1_000,
  cache_creation_input_tokens: 20,
};

describe("subagent tracking", () => {
  test("A1 a subagent shows up 300 ms after its first step, in one update, with what the engine lists for it", async ($, on) => {
    const world = engineBeneath(on);
    world.list({
      id: SUBAGENT,
      model: "claude-resolved-model",
      description: "scan repo",
      type: "Explore",
      name: "scout",
    });
    world.say("main", [agentCall("spawn-1", SUBAGENT, { run_in_background: true })]);

    await stepAgent($, SUBAGENT);

    await world.clock.advance(FLUSH_MS - 1);
    const beforeFlush = world.updatesTo("agents");
    await world.clock.advance(1);

    expect(beforeFlush).toHaveLength(0);
    expect(world.updatesTo("agents")).toHaveLength(1);
    expect(world.agent(SUBAGENT)).toMatchObject({
      id: SUBAGENT,
      type: "Explore",
      description: "scan repo",
      name: "scout",
      background: true,
      status: "running",
    });
  });

  test("A5 a subagent started by another one keeps its parent", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.list({ id: SECOND_SUBAGENT, parentId: SUBAGENT });

    await stepAgent($, SUBAGENT);
    await stepAgent($, SECOND_SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SECOND_SUBAGENT)?.parentId).toBe(SUBAGENT);
  });

  test("A6 a subagent that ends with an error is shown as failed", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    await stepAgent($, SUBAGENT);

    await $.turn.complete(completion(SUBAGENT, "error"));
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SUBAGENT)?.status).toBe("failed");
  });

  test("A7 after /clear the tab data is empty", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    await $.classic.SessionStart({ source: "clear" });
    await world.clock.advance(FLUSH_MS);

    expect(world.tree()).toEqual({});
  });

  test("A8 a command a subagent is running shows its first line, and is gone once its answer is in", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.say(SUBAGENT, [bashCall("call-1", "npm test\n--silent")]);

    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    const whileRunning = world.agent(SUBAGENT)?.running;
    world.say(SUBAGENT, [{ ...bashCall("call-1", "npm test\n--silent"), text: "ok" }]);
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(whileRunning).toEqual([{ callId: "call-1", tool: "Bash", target: "npm test" }]);
    expect(world.agent(SUBAGENT)?.running).toEqual([]);
  });

  test("A9 a file a subagent is reading shows as its target", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.say(SUBAGENT, [
      { tool_use_id: "call-1", tool: "Read", input: { file_path: "/repo/src/main.ts" } },
    ]);

    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SUBAGENT)?.running).toEqual([
      { callId: "call-1", tool: "Read", target: "/repo/src/main.ts" },
    ]);
  });

  test("A10 a subagent model request shows its model, effort and tokens", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.answerStepsWith(STEP_USAGE);

    await stepAgent($, SUBAGENT, { model: "claude-opus-step", effort: "high" });
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SUBAGENT)).toMatchObject({
      model: "claude-opus-step",
      effort: "high",
      tokensOut: 50,
      ctxTokens: 1_170,
    });
  });

  test("A11 a changed session cost shows as the new dollar amount", async ($, on) => {
    const world = engineBeneath(on);

    await $.session.measure(measurement(0.42));
    await $.session.measure(measurement(0.5));
    await world.clock.advance(FLUSH_MS);

    expect(world.stored("sessionUsd")).toBe(0.5);
  });

  test("A17 the same step fired twice gives no second update and no doubled tokens", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.say(SUBAGENT, [bashCall("call-1", "ls")]);
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    const afterFirst = world.updatesTo("agents").length;

    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SUBAGENT)?.running).toHaveLength(1);
    expect(world.updatesTo("agents")).toHaveLength(afterFirst);
  });
});

describe("update batching", () => {
  test("A2 20 steps with new tool calls inside 300 ms give one update", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    world.forgetUpdates();
    world.say(
      SUBAGENT,
      range(20).map((i) => bashCall(`call-${i}`, `echo ${i}`)),
    );

    await Promise.all(range(20).map(() => stepAgent($, SUBAGENT)));
    await world.clock.advance(FLUSH_MS);

    expect(world.updatesTo("agents")).toHaveLength(1);
  });

  test("A12 the same session cost reported twice gives one update", async ($, on) => {
    const world = engineBeneath(on);

    await $.session.measure(measurement(0.42));
    await $.session.measure(measurement(0.42));
    await world.clock.advance(FLUSH_MS);

    expect(world.updatesTo("sessionUsd")).toEqual([0.42]);
  });

  test("A13 two subagents started inside 300 ms give one update, and later activity gives a new one", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.list({ id: SECOND_SUBAGENT });

    await stepAgent($, SUBAGENT);
    await stepAgent($, SECOND_SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    const afterBothStarts = world.updatesTo("agents");
    world.say(SUBAGENT, [bashCall("call-1", "ls")]);
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(afterBothStarts).toHaveLength(1);
    expect(Object.keys(afterBothStarts[0] as AgentTree)).toEqual([SUBAGENT, SECOND_SUBAGENT]);
    expect(world.updatesTo("agents")).toHaveLength(2);
  });

  test("A15 the 61st subagent pushes out the oldest finished one and 60 stay", async ($, on) => {
    const world = engineBeneath(on);
    for (const i of range(61)) world.list({ id: `agent-${i + 1}` });
    for (const i of range(61)) await stepAgent($, `agent-${i + 1}`);
    await $.turn.complete(completion("agent-5", "answer"));
    await world.clock.advance(10);
    await $.turn.complete(completion("agent-9", "answer"));

    await world.clock.advance(FLUSH_MS);

    expect(Object.keys(world.tree())).toHaveLength(60);
    expect(world.agent("agent-5")).toBeUndefined();
    expect(world.agent("agent-9")).toMatchObject({ status: "done" });
  });
});

describe("what is left out", () => {
  test("A4 a step of an agent the engine does not list records nothing until it is listed", async ($, on) => {
    const world = engineBeneath(on);

    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    const whileUnlisted = Object.keys(world.tree());
    world.list({ id: SUBAGENT });
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(whileUnlisted).toEqual([]);
    expect(Object.keys(world.tree())).toEqual([SUBAGENT]);
    expect(world.updatesTo("agents")).toHaveLength(1);
  });

  test('A3 a main-chat model request never reaches the tracker, even next to a subagent listed with the id "undefined"', async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: "undefined" });
    world.answerStepsWith(STEP_USAGE);

    await stepMain($);
    await world.clock.advance(FLUSH_MS);

    expect(world.agent("undefined")).toBeUndefined();
    expect(world.updatesTo("agents")).toHaveLength(0);
  });

  test("A14 a main-chat tool call leaves the tab data untouched and gives no update", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);
    world.forgetUpdates();
    world.say("main", [bashCall("main-call", "ls")]);

    await stepMain($);
    await world.clock.advance(FLUSH_MS);

    expect(Object.keys(world.tree())).toEqual([SUBAGENT]);
    expect(world.agent(SUBAGENT)?.running).toEqual([]);
    expect(world.updatesTo("agents")).toHaveLength(0);
  });
});

describe("failing tools", () => {
  test("A16 a command that failed is no longer shown as running", async ($, on) => {
    const world = engineBeneath(on);
    world.list({ id: SUBAGENT });
    world.say(SUBAGENT, [{ ...bashCall("call-1", "false"), text: "boom", isError: true }]);

    await stepAgent($, SUBAGENT);
    await world.clock.advance(FLUSH_MS);

    expect(world.agent(SUBAGENT)?.running).toEqual([]);
  });
});

type ListedFields = Partial<AgentInfo> & { id: string };
type ToolUse = SessionMessage["toolUses"][number];

type TrackerWorld = {
  clock: MockClock;
  tree: () => AgentTree;
  agent: (id: string) => AgentNode | undefined;
  stored: (key: string) => unknown;
  updatesTo: (key: string) => unknown[];
  forgetUpdates: () => void;
  list: (fields: ListedFields) => void;
  say: (whose: string, toolUses: ToolUse[]) => void;
  answerStepsWith: (usage: TurnUsage) => void;
};

function engineBeneath(on: On): TrackerWorld {
  const clock = mock.clock(on, { now: START });
  const values = new Map<string, { value: unknown; version: number }>();
  const updates: { key: string; value: unknown }[] = [];
  const listed: AgentInfo[] = [];
  const transcripts = new Map<string, SessionMessage[]>();
  let stepUsage: TurnUsage | null = null;

  on("state.get", (_$, e) => ({
    value: values.get(e.key) ?? { value: undefined, version: 0 },
  }));
  on("state.set", (_$, e) => {
    const key = e.key;
    const version = (values.get(key)?.version ?? 0) + 1;
    values.set(key, { value: e.value, version });
    updates.push({ key, value: e.value });
    return { value: { isSet: true, version } };
  });
  on("session.usage", () => ({
    value: {
      startedAt: START,
      context: { window: 200_000 },
      rateLimits: [],
    } as unknown as SessionUsage,
  }));
  on("session.cwd", () => ({ value: SESSION_DIRECTORY }));
  on("ui.open", () => ({ value: { isPlaced: true } }));
  on("agent.list", () => ({ value: listed }));
  on("session.messages", (_$, e) => ({ value: transcripts.get(e.agentId ?? "main") ?? [] }));
  on("turn.step", async function* (_$, e) {
    return stepResult(e.turnId, e.index, stepUsage);
  });
  on("turn.complete", (_$, e) => ({ text: e.answer }));
  on("session.measure", (_$, e) => ({ changed: e.changed }));
  on("classic.SessionStart", () => ({}));

  const tree = () => (values.get("agents")?.value ?? {}) as AgentTree;

  return {
    clock,
    tree,
    agent: (id) => tree()[id],
    stored: (key) => values.get(key)?.value,
    updatesTo: (key) =>
      updates.filter((update) => update.key === key).map((update) => update.value),
    forgetUpdates: () => updates.splice(0),
    list: (fields) => {
      listed.push({
        description: "work",
        type: "general-purpose",
        status: "running",
        kind: "local_agent",
        cwd: SESSION_DIRECTORY,
        ...fields,
      } as AgentInfo);
    },
    say: (whose, toolUses) => {
      transcripts.set(whose, [{ role: "assistant", text: "", toolUses }]);
    },
    answerStepsWith: (usage) => {
      stepUsage = usage;
    },
  };
}

function bashCall(id: string, command: string): ToolUse {
  return { tool_use_id: id, tool: "Bash", input: { command } };
}

function agentCall(id: string, agentId: string, input: Record<string, unknown>): ToolUse {
  return { tool_use_id: id, tool: "Agent", input, agentId };
}

function completion(agentId: string, reason: "answer" | "error") {
  return {
    answer: "",
    durationMs: 5,
    isAborted: false,
    turnId: "turn-1",
    agentId,
    reason,
  } as const;
}

function measurement(usd: number): SessionMeasureInput {
  return { context: { window: 200_000 }, rateLimits: [], cost: { usd }, changed: ["cost"] };
}

type StepOverrides = { model?: string; effort?: string };

async function stepAgent($: Engine, agentId: string, overrides: StepOverrides = {}): Promise<void> {
  const stream = $.turn.step({
    turnId: "turn-1",
    index: 0,
    model: "claude-opus-step",
    messageCount: 3,
    agentId,
    ...overrides,
  } as never);
  for await (const _chunk of stream) continue;
}

async function stepMain($: Engine): Promise<void> {
  const stream = $.turn.step({
    turnId: "turn-1",
    index: 0,
    model: "claude-opus-step",
    messageCount: 3,
  });
  for await (const _chunk of stream) continue;
}

function stepResult(turnId: string, index: number, usage: TurnUsage | null): TurnStepResult {
  return { turnId, index, answer: "", toolUses: [], stopReason: "end_turn", usage };
}

function range(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i);
}
