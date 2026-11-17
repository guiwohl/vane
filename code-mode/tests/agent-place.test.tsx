import { describe, expect, mock, test } from "claude-code/testing";
import type { AgentInfo, On, SessionMessage } from "claude-code";
import type { Engine, MockClock, Mounted } from "claude-code/testing";

import type { AgentNode, AgentTree } from "../hooks/agents-model";

type Pane = Mounted<"terminal", "Pane">;
type Node = { type: string; props?: Record<string, unknown>; children?: unknown[] };
type GitAnswer = { exitCode: number; stdout: string };

const NOW = 200_000;
const FLUSH_MS = 400;
const COLUMNS = 100;
const TALL_ROWS = 40;
const MAIN_ROOT = "/work/vane";
const WORKTREE_ROOT = "/work/vane-signals";
const written = new Map<string, unknown>();
const store = new Map<string, { value: unknown; version: number }>();
const GIT_ARGV = [
  "git",
  "-C",
  WORKTREE_ROOT,
  "rev-parse",
  "--show-toplevel",
  "--abbrev-ref",
  "HEAD",
];

describe("branch line in the card", () => {
  test("P1 an agent in its own worktree shows the branch and the worktree folder", async ($, on) => {
    world(on);

    const rows = await rowTexts(
      await paneWith($, [
        agent({
          id: "a",
          description: "alpha",
          branch: "feature/signals",
          worktree: "vane-signals",
        }),
      ]),
    );

    expect(rows.map((text) => text.trim())).toContain("⎇ feature/signals · vane-signals");
  });

  test("P2 an agent in the main checkout shows the branch alone", async ($, on) => {
    world(on);

    const rows = await rowTexts(
      await paneWith($, [
        agent({ id: "a", description: "alpha", status: "running", branch: "main" }),
      ]),
    );

    expect(rows.some((text) => text.includes("⎇ main") && !text.includes("·"))).toBe(true);
  });

  test("P3 an agent with no known place shows no branch line", async ($, on) => {
    world(on);

    const rows = await rowTexts(await paneWith($, [agent({ id: "a", description: "alpha" })]));

    expect(rows.some((text) => text.includes("⎇"))).toBe(false);
  });
});

describe("finding the place", () => {
  test("P5 an agent listed with a cwd runs one git command and shows the worktree", async ($, on) => {
    const w = world(on, { [WORKTREE_ROOT]: answer(WORKTREE_ROOT, "feature/signals") });
    w.list("agent-1", WORKTREE_ROOT);

    await step($, "agent-1");
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toEqual([GIT_ARGV]);
    expect(w.tree()["agent-1"]).toMatchObject({
      branch: "feature/signals",
      worktree: "vane-signals",
    });
  });

  test("P6 an agent in the main checkout gets the branch and no worktree", async ($, on) => {
    const w = world(on, { [`${MAIN_ROOT}/sub`]: answer(MAIN_ROOT, "main") });
    w.list("agent-1", `${MAIN_ROOT}/sub`);

    await step($, "agent-1");
    await w.clock.advance(FLUSH_MS);

    expect(w.tree()["agent-1"]?.branch).toBe("main");
    expect(w.tree()["agent-1"]?.worktree).toBeUndefined();
  });

  test("P7 a second agent in the same directory spawns no new process", async ($, on) => {
    const w = world(on, { [WORKTREE_ROOT]: answer(WORKTREE_ROOT, "feature/signals") });
    w.list("agent-1", WORKTREE_ROOT);
    w.list("agent-2", WORKTREE_ROOT);
    await step($, "agent-1");

    await step($, "agent-2");
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toHaveLength(1);
    expect(w.tree()["agent-2"]?.branch).toBe("feature/signals");
  });

  test("P8 tool calls of a placed agent spawn no process", async ($, on) => {
    const w = world(on, { [WORKTREE_ROOT]: answer(WORKTREE_ROOT, "feature/signals") });
    w.list("agent-1", WORKTREE_ROOT);
    await step($, "agent-1");

    w.say("agent-1", [
      { tool: "Edit", file_path: `${WORKTREE_ROOT}/src/a.ts` },
      { tool: "Bash", command: `cd ${WORKTREE_ROOT} && ls` },
    ]);
    await step($, "agent-1");

    expect(w.processes).toHaveLength(1);
  });

  test("P9 the directory of a first file edit places an agent that had the session cwd", async ($, on) => {
    const w = world(on, { [`${WORKTREE_ROOT}/src`]: answer(WORKTREE_ROOT, "feature/signals") });
    w.list("agent-1", MAIN_ROOT);

    w.say("agent-1", [{ tool: "Write", file_path: `${WORKTREE_ROOT}/src/a.ts` }]);
    await step($, "agent-1");
    await w.clock.advance(FLUSH_MS);

    expect(w.tree()["agent-1"]).toMatchObject({
      branch: "feature/signals",
      worktree: "vane-signals",
    });
  });

  test("P10 an agent whose directory is unknown spawns no process and has no branch", async ($, on) => {
    const w = world(on);
    w.list("agent-1", MAIN_ROOT);

    w.say("agent-1", [
      { tool: "Bash", command: "npm test" },
      { tool: "Read", file_path: "relative/file.ts" },
    ]);
    await step($, "agent-1");
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toEqual([]);
    expect(w.tree()["agent-1"]?.branch).toBeUndefined();
  });

  test("P11 a directory outside any repo is asked once and shows no branch", async ($, on) => {
    const w = world(on);
    w.list("agent-1", "/tmp/none");

    w.say("agent-1", [
      { tool: "Bash", command: "cd /tmp/none && ls" },
      { tool: "Read", file_path: "/tmp/none/a.txt" },
    ]);
    await step($, "agent-1");
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toHaveLength(1);
    expect(w.tree()["agent-1"]?.branch).toBeUndefined();
  });

  test("P12 the main chat steps spawn no process", async ($, on) => {
    const w = world(on);
    w.say("main", [{ tool: "Edit", file_path: `${WORKTREE_ROOT}/src/a.ts` }]);

    await step($);
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toEqual([]);
  });

  test("P13 when the agent finishes its branch is read once more", async ($, on) => {
    const w = world(on, { [WORKTREE_ROOT]: answer(WORKTREE_ROOT, "feature/signals") });
    w.list("agent-1", WORKTREE_ROOT);
    await step($, "agent-1");
    w.answers[WORKTREE_ROOT] = answer(WORKTREE_ROOT, "feature/signals-2");

    await $.turn.complete({
      answer: "",
      durationMs: 5,
      isAborted: false,
      turnId: "t",
      agentId: "agent-1",
      reason: "answer",
    } as never);
    await w.clock.advance(FLUSH_MS);

    expect(w.processes).toHaveLength(2);
    expect(w.tree()["agent-1"]?.branch).toBe("feature/signals-2");
  });
});

type World = {
  clock: MockClock;
  processes: string[][];
  answers: Record<string, GitAnswer>;
  tree: () => AgentTree;
  list: (id: string, cwd: string) => void;
  say: (whose: string, calls: ({ tool: string } & Record<string, unknown>)[]) => void;
};

function answer(root: string, branch: string): GitAnswer {
  return { exitCode: 0, stdout: `${root}\n${branch}\n` };
}

function world(on: On, answers: Record<string, GitAnswer> = {}): World {
  const clock = mock.clock(on, { now: NOW });
  const processes: string[][] = [];
  store.clear();
  written.clear();
  const listed: AgentInfo[] = [];
  const transcripts = new Map<string, SessionMessage[]>();
  on("state.get", (_$, e, next) => {
    const seeded = store.get(e.key);
    return seeded ? { value: seeded } : next(e);
  });
  on("state.set", (_$, e, next) => {
    store.delete(e.key);
    written.set(e.key, e.value);
    return next(e);
  });
  on("process.run", (_$, e) => {
    processes.push([...e.argv]);
    const dir = e.argv[2] ?? "";
    const { exitCode, stdout } = answers[dir] ?? { exitCode: 128, stdout: "" };
    return { value: { exitCode, stdout, stderr: "" } } as never;
  });
  on("session.cwd", () => ({ value: MAIN_ROOT }));
  on("session.usage", () => ({
    value: { startedAt: NOW, context: { window: 200_000 }, rateLimits: [] },
  }));
  on("ui.open", () => ({ value: { isPlaced: true } }));
  on("session.messages", (_$, e) => ({ value: transcripts.get(e.agentId ?? "main") ?? [] }));
  on("turn.step", async function* (_$, e) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: "end_turn",
      usage: null,
    };
  });
  on("turn.complete", (_$, e) => ({ text: e.answer }));
  on("classic.SessionStart", () => ({}));
  mock.env(on, { HOME: "/h/u" });
  on("session.model", () => ({ value: "opus" }));
  on("ui.render", { component: "Pane" }, ($, e) => {
    const { Text } = $.ui.resolve(e);
    return <Text>engine pane</Text>;
  });
  on("agent.list", () => ({ value: listed }));
  return {
    clock,
    processes,
    answers,
    tree: () => (written.get("agents") ?? {}) as AgentTree,
    list: (id, cwd) => {
      listed.push({
        id,
        description: "work",
        type: "general-purpose",
        status: "running",
        kind: "local_agent",
        cwd,
      } as AgentInfo);
    },
    say: (whose, calls) => {
      const toolUses = calls.map(({ tool, ...input }, index) => ({
        tool_use_id: `${whose}-${index}`,
        tool,
        input,
      }));
      transcripts.set(whose, [{ role: "assistant", text: "", toolUses }]);
    },
  };
}

async function step($: Engine, agentId?: string): Promise<void> {
  const stream = $.turn.step({
    turnId: "turn-1",
    index: 0,
    model: "sonnet",
    messageCount: 1,
    ...(agentId !== undefined && { agentId }),
  });
  for await (const _chunk of stream) continue;
}

function agent(fields: Partial<AgentNode> & { id: string }): AgentNode {
  return {
    type: "general-purpose",
    description: fields.id,
    background: false,
    model: "sonnet",
    status: "running",
    startedAt: NOW - 10_000,
    ctxTokens: 0,
    tokensIn: 0,
    tokensOut: 0,
    running: [],
    ...fields,
  };
}

async function paneWith($: Engine, agents: AgentNode[], rows: number = TALL_ROWS): Promise<Pane> {
  store.set("agents", {
    value: Object.fromEntries(agents.map((one) => [one.id, one])),
    version: 1,
  });
  const pane = await $.ui.mount({
    plugin: "vane-code-mode",
    surface: "terminal",
    component: "Pane",
    requestId: "session",
    props: {
      title: "Session",
      isFocused: false,
      bodyColumns: COLUMNS,
      placement: "dock",
      scroll: { offset: 0, bodyRows: rows },
      view: {},
    },
    viewport: { columns: COLUMNS, rows },
  });
  const tab = (await pane.findAll({ type: "Button" })).find(
    (button) => button.props.label === "Agents",
  );
  if (tab?.key) await pane.press({ key: tab.key });
  return pane;
}

async function rowTexts(pane: Pane): Promise<string[]> {
  return linesOf((await pane.drawn()) as unknown as Node).filter((text) => text !== "");
}

function linesOf(node: Node): string[] {
  if (node.type === "Text") return [textOf(node)];
  const children = elementsIn(node);
  const isRow =
    node.type === "Box" &&
    !["column", "column-reverse"].includes(String(node.props?.flexDirection));
  if (isRow && !children.some(holdsColumn)) return [textOf(node)];
  return children.flatMap(linesOf);
}

function holdsColumn(node: Node): boolean {
  const isColumn =
    node.type === "Box" && ["column", "column-reverse"].includes(String(node.props?.flexDirection));
  return isColumn || elementsIn(node).some(holdsColumn);
}

function elementsIn(node: Node): Node[] {
  return (node.children ?? []).filter(
    (child): child is Node => typeof child === "object" && child !== null,
  );
}

function textOf(node: Node): string {
  if (node.type === "Button") return typeof node.props?.label === "string" ? node.props.label : "";
  return (node.children ?? [])
    .map((child) => (typeof child === "string" ? child : textOf(child as Node)))
    .join("");
}
