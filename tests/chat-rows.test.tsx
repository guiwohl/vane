import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On } from "claude-code";

import type { ChatAgent, ChatFlow } from "../types";
import { callStarted, NO_AGENTS, spawned, turnEnded } from "../hooks/rich-chat/agents/model";
import { collect, textOf } from "./draw-tree";
import type { Node } from "./draw-tree";

const WIDE = { columns: 180, rows: 40 };
const ROW_CELLS = 100;
const SETTLED = { isRunning: false, isErrored: false, isInterrupted: false };

const READ = {
  ...SETTLED,
  tool_use_id: "read-1",
  tool: "Read",
  input: { file_path: "/work/cart.ts" },
  output: { type: "text", file: { filePath: "/work/cart.ts", content: "one", numLines: 1 } },
};

const COMMAND = {
  ...SETTLED,
  tool_use_id: "bash-1",
  tool: "Bash",
  input: { command: "npm test" },
  isErrored: true,
  output: "Exit code 1\n  run total\nexpected 20 received 10\n1 suite\n",
};

const AGENT_INPUT = { description: "Review the cart", prompt: "Look", name: "cart-review" };

const LAUNCHED = {
  ...SETTLED,
  tool_use_id: "agent-1",
  tool: "Agent",
  input: AGENT_INPUT,
  output: { status: "async_launched", agentId: "a1" },
};

const ONE_AGENT = callStarted(spawned(NO_AGENTS, { id: "a1", name: "cart-review", at: 1000 }), {
  agentId: "a1",
  callId: "c1",
  tool: "Read",
  target: "/work/total.ts",
});

describe("chat rows", () => {
  test("a row right after another row or a note has no blank line above", async ($, on) => {
    worldOf(on, { flow: { notes: [], tightRows: ["read-1"] } });

    expect(await gapAbove($, [READ])).toBe(0);
    expect(await gapAbove($, [{ ...READ, tool_use_id: "read-2" }])).toBe(1);
  });

  test("the running dot and the cross take the arrow's place", async ($, on) => {
    worldOf(on, {});
    const running = { ...READ, isRunning: true, output: undefined };

    expect((await lineOf($, [READ])).startsWith("▸Read cart.ts")).toBe(true);
    expect((await lineOf($, [running])).startsWith("●Reading cart.ts")).toBe(true);
    expect((await lineOf($, [COMMAND])).startsWith("✗npm test failed")).toBe(true);
  });

  test("an open failed row shows the open arrow and no reason line", async ($, on) => {
    worldOf(on, {});
    const row = await mountGroup($, [COMMAND]);
    await row.press({ key: "activity" });

    const tree = await row.drawn();

    expect(textIn(tree).startsWith("▾npm test failed")).toBe(true);
    expect(reasonLines(tree)).toEqual([]);
  });

  test("the running dot is in the permission colour until a colour is chosen", async ($, on) => {
    worldOf(on, {});

    expect(await dotColor($)).toBe("permission");
  });

  test("the running dot follows a chosen colour", async ($, on) => {
    worldOf(on, { color: "red" });

    expect(await dotColor($)).toBe("red_FOR_SUBAGENTS_ONLY");
  });

  test("the duration stays near its row on a wide screen", async ($, on) => {
    worldOf(on, {});
    const row = await mountGroup($, [READ]);

    const tree = await row.drawn();

    const [line] = collect(tree, "Box").filter((box) => box.props?.flexDirection === "row");
    expect(line?.props?.width).toBe(ROW_CELLS);
  });

  test("a failed command shows its most telling line", async ($, on) => {
    worldOf(on, {});
    const row = await mountGroup($, [COMMAND, { ...COMMAND, tool_use_id: "bash-2" }]);

    const tree = await row.drawn();

    expect(reasonLines(tree)).toEqual(["expected 20 received 10"]);
  });

  test("a failed command without an error line shows its last line", async ($, on) => {
    worldOf(on, {});
    const row = await mountGroup($, [{ ...COMMAND, output: "Exit code 1\none\ntwo\n" }]);

    expect(reasonLines(await row.drawn())).toEqual(["two"]);
  });

  test("another failed tool shows its first line", async ($, on) => {
    worldOf(on, {});
    const output = "<tool_use_error>File does not exist.\nTry again</tool_use_error>";
    const row = await mountGroup($, [{ ...READ, isErrored: true, output }]);

    expect(reasonLines(await row.drawn())).toEqual(["File does not exist."]);
  });

  test("a rejection by the user gets no reason line", async ($, on) => {
    worldOf(on, {});
    const output = "The user doesn't want to proceed with this tool use. It was rejected.";
    const row = await mountGroup($, [{ ...COMMAND, output }]);

    expect(reasonLines(await row.drawn())).toEqual([]);
  });

  test("a failed script shows the script's error", async ($, on) => {
    worldOf(on, {});
    const script = {
      ...SETTLED,
      tool_use_id: "script-1",
      tool: "REPL",
      input: { code: "boom()", description: "Look around" },
      output: { error: "ReferenceError: boom is not defined\n    at <eval>" },
    };
    const row = await mountGroup($, [script]);

    const tree = await row.drawn();

    expect(reasonLines(tree)).toEqual(["ReferenceError: boom is not defined"]);
  });

  test("a background agent still running reads as name and step", async ($, on) => {
    worldOf(on, { agents: ONE_AGENT });

    expect(await lineOf($, [LAUNCHED])).toContain("●cart-review · Read total.ts");
  });

  test("a running agent call is matched by its description", async ($, on) => {
    worldOf(on, { agents: ONE_AGENT });
    const running = { ...LAUNCHED, isRunning: true, output: undefined };

    expect(await lineOf($, [running])).toContain("●cart-review · Read total.ts");
  });

  test("an agent started inside a script reads as name and step", async ($, on) => {
    worldOf(on, { agents: ONE_AGENT });
    const script = { id: "script-1", startedAt: 500, endedAt: 900, calls: [{ id: "repl_1" }] };
    const inner = { tool: "Agent", input: AGENT_INPUT, output: LAUNCHED.output, isErrored: false };
    on("state.get", { key: "chatScripts" }, () => ({ value: { value: [script], version: 1 } }));
    on("state.get", { key: "chatInner" }, () => ({ value: { value: inner, version: 1 } }));
    const row = { ...SETTLED, tool_use_id: "script-1", tool: "REPL", output: {} };

    const line = await lineOf($, [{ ...row, input: { code: "", description: "Fan out" } }]);

    expect(line).toContain("●Fan out · cart-review · Read total.ts");
  });

  test("an agent nothing matches keeps the plain wording", async ($, on) => {
    worldOf(on, {});
    const running = { ...LAUNCHED, isRunning: true, output: undefined };

    expect(await lineOf($, [running])).toContain("●Asking Review the cart");
  });

  test("an ended background agent is settled and shows how long it ran", async ($, on) => {
    const ended = turnEnded(ONE_AGENT, { agentId: "a1", status: "done", answer: "ok", at: 73_000 });
    worldOf(on, { agents: ended });

    const line = await lineOf($, [LAUNCHED]);

    expect(line).toContain("▸Asked Review the cart");
    expect(line).toContain("1m 12s");
  });

  test("a background agent that failed says why", async ($, on) => {
    const end = { agentId: "a1", status: "failed", answer: "Ran out of turns", at: 3000 } as const;
    worldOf(on, { agents: turnEnded(ONE_AGENT, end) });
    const row = await mountGroup($, [LAUNCHED]);

    const tree = await row.drawn();

    expect(textIn(tree)).toContain("✗Review the cart failed");
    expect(reasonLines(tree)).toEqual(["Ran out of turns"]);
  });
});

type World = { flow?: ChatFlow; agents?: ChatAgent[]; color?: string };

function worldOf(on: On, { flow, agents, color }: World): void {
  mock.clock(on);
  mock.env(on, { HOME: "/home/me" });
  on("session.cwd", () => ({ value: "/work" }));
  const seeded: Record<string, unknown> = {
    chatFlow: flow,
    chatAgents: agents,
    sessionColor: color,
  };
  on("state.get", (_$, e, next) =>
    seeded[e.key] === undefined ? next(e) : { value: { value: seeded[e.key], version: 1 } },
  );
}

function mountGroup($: Engine, calls: object[]) {
  return $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "ToolGroup",
    requestId: "group",
    props: { calls: calls as never, isActive: false, isExpanded: false },
    viewport: WIDE,
  });
}

async function treeOf($: Engine, calls: object[]): Promise<Node> {
  const row = await mountGroup($, calls);
  const tree = await row.drawn();
  await row.unmount();
  return tree;
}

async function lineOf($: Engine, calls: object[]): Promise<string> {
  return textIn(await treeOf($, calls));
}

async function gapAbove($: Engine, calls: object[]): Promise<unknown> {
  return (await treeOf($, calls)).props?.marginTop;
}

async function dotColor($: Engine): Promise<unknown> {
  const tree = await treeOf($, [{ ...READ, isRunning: true, output: undefined }]);
  return collect(tree, "Text").find((node) => textOf(node) === "●")?.props?.color;
}

function reasonLines(tree: Node): string[] {
  return collect(tree, "Box")
    .filter((box) => box.props?.paddingLeft !== undefined)
    .map(textIn);
}

function textIn(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textIn).join("");
  if (typeof node !== "object" || node === null) return "";
  const { children, props } = node as { children?: unknown; props?: Record<string, unknown> };
  return textIn(children) + textIn(props?.children);
}
