import { describe, expect, test } from "claude-code/testing";
import type { SessionMessage } from "claude-code";
import type { Engine } from "claude-code/testing";

import { UNMEASURED_MS } from "../hooks/activity-track";
import { recordOf, recordsOf } from "../hooks/call-lookup";
import type { CallRecord } from "../types";
import {
  NARROW,
  SHORT,
  WIDE,
  buttonKeys,
  mountPane,
  pressButton,
  rowWith,
  runTool,
  screenOf,
  worldOf,
} from "./pane-world";
import type { Size, World } from "./pane-world";

const GROUP_SIZE = 15;
const FAILED_INDEX = 3;
const TWO_SECONDS_MS = 2000;

type Use = NonNullable<SessionMessage["toolUses"]>[number];

function use(id: string, extra: Partial<Use> = {}): Use {
  return { tool_use_id: id, tool: "Bash", input: { command: `echo ${id}` }, ...extra };
}

function messagesOf(...uses: Use[]): SessionMessage[] {
  return [{ role: "assistant", text: "", toolUses: uses }];
}

function stored(id: string): CallRecord {
  return {
    id,
    tool: "Read",
    target: "stored-target",
    ms: 1,
    isErrored: false,
    added: 0,
    removed: 0,
    input: "stored",
    output: "stored",
  };
}

describe("call lookup", () => {
  test("L1 recordsOf returns the records in the order of the ids", () => {
    const messages = messagesOf(use("a"), use("b"), use("c"));

    expect(recordsOf([], messages, ["c", "a", "b"]).map((call) => call.id)).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  test("L2 recordsOf drops ids that resolve to nothing", () => {
    const messages = messagesOf(use("a"));

    expect(recordsOf([], messages, ["nope", "a", "gone"]).map((call) => call.id)).toEqual(["a"]);
  });

  test("L3 recordsOf prefers the stored record over a rebuilt one", () => {
    const messages = messagesOf(use("a"));

    const [call] = recordsOf([stored("a")], messages, ["a"]);

    expect(call?.target).toBe("stored-target");
  });

  test("L4 recordsOf keeps a repeated id as many times as it is asked", () => {
    const messages = messagesOf(use("a"));

    expect(recordsOf([], messages, ["a", "a"])).toHaveLength(2);
  });

  test("L5 recordsOf rebuilds the duration and the error flag from the tool use", () => {
    const messages = messagesOf(use("a", { durationMs: TWO_SECONDS_MS, isError: true }), use("b"));

    const [first, second] = recordsOf([], messages, ["a", "b"]);

    expect([first?.ms, first?.isErrored]).toEqual([TWO_SECONDS_MS, true]);
    expect([second?.ms, second?.isErrored]).toEqual([UNMEASURED_MS, false]);
  });

  test("L6 recordOf still answers one id, or nothing", () => {
    const messages = messagesOf(use("a"));

    expect(recordOf([], messages, "a")?.id).toBe("a");
    expect(recordOf([], messages, "zzz")).toBeUndefined();
  });
});

describe("call list", () => {
  test("C1 Details on a group of several calls lists one row per call with its dot", async ($, on) => {
    const world = worldOf(on);
    const ids = groupOf(world, 3, 2);
    const pane = await mountPane($, WIDE);

    await pressDetails($, ids);
    await pane.redraw();

    expect(await buttonKeys(pane)).toContain("back");
    const rows = await screenOf(pane, WIDE);
    ids.forEach((id) => expect(rowWith(rows, `echo ${id}`)).toBeDefined());
    expect(rowWith(rows, "echo g2")).toContain("✗");
    expect(rowWith(rows, "echo g1")).toContain("✓");
    expect(rowWith(rows, "3 calls")).toContain("1 failed");
  });

  test("C2 a row shows the tool name and the measured duration, blank when unmeasured", async ($, on) => {
    const world = worldOf(on);
    world.mainMessages = messagesOf(use("g1", { durationMs: TWO_SECONDS_MS }), use("g2"));
    const pane = await mountPane($, WIDE);

    await pressDetails($, ["g1", "g2"]);
    await pane.redraw();

    const rows = await screenOf(pane, WIDE);
    expect(rowWith(rows, "echo g1")).toContain("Bash");
    expect(rowWith(rows, "echo g1")?.endsWith("2s")).toBe(true);
    expect(rowWith(rows, "echo g2")?.endsWith("echo g2")).toBe(true);
  });

  test("C3 a list of fifteen calls scrolls under a small pane", async ($, on) => {
    const world = worldOf(on);
    const ids = groupOf(world, GROUP_SIZE, -1);
    const pane = await mountPane($, SHORT);
    await pressDetails($, ids);
    await pane.redraw();

    const keys = (await buttonKeys(pane)).filter((key) => key.startsWith("call-"));

    expect(keys.length).toBeGreaterThan(0);
    expect(keys.length).toBeLessThan(GROUP_SIZE);
    expect(keys[0]).toBe("call-g1");
  });

  test("C4 pressing a row opens exactly that call's detail", async ($, on) => {
    const world = worldOf(on);
    const ids = groupOf(world, 3, FAILED_INDEX);
    const pane = await mountPane($, WIDE);
    await pressDetails($, ids);
    await pane.redraw();

    await pressButton(pane, "call-g2");

    const drawn = JSON.stringify(await pane.drawn());
    expect(rowWith(await screenOf(pane, WIDE), "done")).toBeDefined();
    expect(drawn).toContain("echo g2");
    expect(drawn).not.toContain("echo g1");
    expect(await buttonKeys(pane)).not.toContain("call-g2");
  });

  test("C5 back from a detail returns to the list, back from the list closes the overlay", async ($, on) => {
    const world = worldOf(on);
    const ids = groupOf(world, 3, FAILED_INDEX);
    const pane = await mountPane($, WIDE);
    await pressDetails($, ids);
    await pane.redraw();
    await pressButton(pane, "call-g2");

    await pressButton(pane, "back");

    expect(await buttonKeys(pane)).toContain("call-g1");
    await pressButton(pane, "back");
    expect(await buttonKeys(pane)).not.toContain("back");
    expect(rowWith(await screenOf(pane, WIDE), "Gauges")).toBeDefined();
  });

  test("C6 a group with one resolvable call goes straight to its detail, whose back closes", async ($, on) => {
    const world = worldOf(on);
    world.mainMessages = messagesOf(use("g1"));
    const pane = await mountPane($, WIDE);

    await pressDetails($, ["g1", "unknown"]);
    await pane.redraw();
    expect(await buttonKeys(pane)).not.toContain("call-g1");
    expect(await buttonKeys(pane)).toContain("back");

    await pressButton(pane, "back");
    expect(await buttonKeys(pane)).not.toContain("back");
  });

  test("C7 a group whose ids resolve to nothing writes no state and opens nothing", async ($, on) => {
    const world = worldOf(on);
    const writes: string[] = [];
    const opened: string[] = [];
    on("state.set", (_$, e, next) => {
      if (e.key.includes("openCall") || e.key.includes("openGroup")) writes.push(e.key);
      return next(e);
    });
    on("ui.open", { id: "session" }, (_$, e) => {
      opened.push(e.id);
      return { value: { isPlaced: true } };
    });
    world.mainMessages = [];
    const pane = await mountPane($, WIDE);

    await pressDetails($, ["x1", "x2"]);
    await pane.redraw();

    expect(writes).toEqual([]);
    expect(opened).toEqual([]);
    expect(await buttonKeys(pane)).not.toContain("back");
  });

  test("C8 a stored call wins over the message copy in the list", async ($, on) => {
    const world = worldOf(on);
    const id = await runTool($, world, { tool: "Bash", command: "echo stored-one" });
    world.mainMessages = messagesOf(
      use(id, { input: { command: "echo message-copy" } }),
      use("g2"),
    );
    const pane = await mountPane($, WIDE);

    await pressDetails($, [id, "g2"]);
    await pane.redraw();

    const rows = (await screenOf(pane, WIDE)).join("\n");
    expect(rows).toContain("echo stored-one");
    expect(rows).not.toContain("echo message-copy");
  });

  test("C9 the list stays legible at the narrow width", async ($, on) => {
    const world = worldOf(on);
    const ids = groupOf(world, 3, 1);
    const pane = await mountPane($, NARROW);
    await pressDetails($, ids);
    await pane.redraw();

    const rows = await screenOf(pane, NARROW);

    rows.forEach((row) => expect(row.length).toBeLessThanOrEqual(NARROW.columns));
    expect(rowWith(rows, "echo g1")).toBeDefined();
  });

  test("C10 the session command clears an open list", async ($, on) => {
    const world = worldOf(on);
    on("command.run", { command: "session" }, () => ({}));
    const ids = groupOf(world, 3, FAILED_INDEX);
    const pane = await mountPane($, WIDE);
    await pressDetails($, ids);
    await pane.redraw();
    expect(await buttonKeys(pane)).toContain("call-g1");

    await $.command.run({ command: "session", args: "" } as never);
    await pane.redraw();

    expect(await buttonKeys(pane)).not.toContain("call-g1");
  });
});

function groupOf(world: World, count: number, failedIndex: number): string[] {
  const ids = Array.from({ length: count }, (_, i) => `g${i + 1}`);
  world.mainMessages = messagesOf(
    ...ids.map((id, i) => use(id, i === failedIndex - 1 ? { isError: true } : {})),
  );
  return ids;
}

async function pressDetails($: Engine, ids: string[], size: Size = WIDE): Promise<void> {
  const group = await $.ui.mount({
    plugin: "vane-code-mode",
    surface: "terminal",
    component: "ToolGroup",
    props: {
      calls: ids.map((id) => ({
        tool_use_id: id,
        tool: "Bash",
        input: { command: `echo ${id}` },
        isRunning: false,
        isErrored: false,
        isInterrupted: false,
      })),
      isActive: false,
      isExpanded: false,
    },
    viewport: { columns: size.columns, rows: 24 },
  });
  const details = (await group.findAll({ type: "Button" })).find(
    (button) => button.props.label === "Details",
  );
  expect(details, "a Details button").toBeDefined();
  await group.press({ key: details?.key ?? "" });
}
