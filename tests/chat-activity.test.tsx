import { describe, expect, mock, test } from "claude-code/testing";
import type { On } from "claude-code";
import type { Engine } from "claude-code/testing";

import { sideBySideRows } from "../hooks/rich-chat/tools/diff-rows";

const WIDE = { columns: 120, rows: 40 };
const NARROW = { columns: 70, rows: 40 };
const SETTLED = { isRunning: false, isErrored: false, isInterrupted: false };
const SCRIPT = { tool: "REPL", code: "await Read({})", description: "Look at the cart" } as const;

const READ = {
  ...SETTLED,
  tool_use_id: "read-1",
  tool: "Read",
  input: { file_path: "/work/cart.ts" },
  output: { type: "text", file: { filePath: "/work/cart.ts", content: "one\ntwo", numLines: 2 } },
};

const COMMAND = {
  ...SETTLED,
  tool_use_id: "bash-1",
  tool: "Bash",
  input: { command: "npm test" },
  output: { stdout: "all green", stderr: "" },
};

const HUNK = {
  oldStart: 4,
  oldLines: 3,
  newStart: 4,
  newLines: 4,
  lines: [" keep", "-old total", "+new total", "+tax", " end"],
};

const EDIT = {
  ...SETTLED,
  tool_use_id: "edit-1",
  tool: "Edit",
  input: { file_path: "/work/cart.ts" },
  output: { filePath: "/work/cart.ts", structuredPatch: [HUNK] },
};

describe("chat activity", () => {
  test("a finished group is one plain line", async ($, on) => {
    worldOf(on);
    const group = await mountGroup($, [READ, COMMAND, EDIT]);

    const text = await shownText(group);

    expect(text).toContain("▸");
    expect(text).toContain("Read cart.ts, ran npm test, edited cart.ts +2 −1");
    expect(text).not.toContain("all green");
  });

  test("a failed call is named in the collapsed line", async ($, on) => {
    worldOf(on);
    const failed = { ...COMMAND, isErrored: true, output: "Exit code 2\nboom" };
    const group = await mountGroup($, [READ, failed]);

    expect(await shownText(group)).toContain("✗npm test failed · exit 2, read cart.ts");
  });

  test("a click opens the group, then a call, and closes again", async ($, on) => {
    worldOf(on);
    const group = await mountGroup($, [READ, COMMAND]);

    await group.press({ key: "activity" });
    expect(await shownText(group)).toContain("2 lines");
    await group.press({ key: "call:bash-1" });
    expect(await shownText(group)).toContain("all green");
    await group.press({ key: "activity" });
    expect(await shownText(group)).not.toContain("all green");
  });

  test("a changed line stands beside the line that replaced it", () => {
    const pairs = sideBySideRows([HUNK]).map((row) =>
      row.kind === "gap" ? null : [row.left?.text, row.right?.text],
    );

    expect(pairs).toEqual([
      ["keep", "keep"],
      ["old total", "new total"],
      [undefined, "tax"],
      ["end", "end"],
    ]);
  });

  test("a diff is side by side when wide and unified when narrow", async ($, on) => {
    worldOf(on);
    const wide = await mountGroup($, [EDIT], WIDE);
    await wide.press({ key: "activity" });
    expect(await shownText(wide)).toContain("│");
    await wide.unmount();

    const narrow = await mountGroup($, [EDIT], NARROW);
    const text = await shownText(narrow);
    expect(text).toContain("old total");
    expect(text).not.toContain("│");
  });

  test("a script opens into its inner calls, which are not drawn twice", async ($, on) => {
    worldOf(on);
    on("tool.call", { tool: "REPL" as never }, () => ({
      result: { asyncDispatched: true, evalId: 7 },
    }));
    on("tool.call", { tool: "Read" }, () => ({ result: READ.output }));
    await callTool($, { ...SCRIPT, tool_use_id: "script-1" });
    await callTool($, { tool: "Read", file_path: "/work/cart.ts", tool_use_id: "repl_1" });
    const row = { ...SETTLED, tool_use_id: "script-1", tool: "REPL", input: SCRIPT, output: {} };

    const running = await mountGroup($, [row]);
    expect(await shownText(running)).toContain("●Look at the cart");
    await running.unmount();
    await $.session.append({
      door: "tool-result",
      origin: { kind: "tool", tool: "Poll" },
      uuid: "row-1",
      message: {
        type: "user",
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "poll-1", content: SCRIPT_ENDED }],
      },
    });

    const script = await mountGroup($, [row]);
    expect(await shownText(script)).toContain("Look at the cart · read cart.ts");
    await script.press({ key: "activity" });
    const text = await shownText(script);
    expect(text).toContain("cart has <2> items");
    expect(text).toContain("Code");
    expect(text).not.toContain("await Read({})");
    await script.unmount();
    const inner = await mountGroup($, [{ ...READ, tool_use_id: "repl_1" }]);
    expect(await shownText(inner)).toBe("");
  });
});

const SCRIPT_ENDED = [
  '<event nonce="n" kind="repl-eval" at="1970-01-01T00:00:01.000Z" eval="7" ms="1000" status="settled">',
  "<result>cart has &lt;2&gt; items</result>",
  "</event>",
].join("\n");

function mountGroup($: Engine, calls: object[], viewport = WIDE) {
  return $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "ToolGroup",
    requestId: "group",
    props: { calls: calls as never, isActive: false, isExpanded: false },
    viewport,
  });
}

async function callTool($: Engine, call: object): Promise<void> {
  await $.tool.call(call as never);
}

async function shownText(ui: { drawn: () => Promise<unknown> }): Promise<string> {
  return textIn(await ui.drawn());
}

function textIn(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textIn).join("");
  if (typeof node !== "object" || node === null) return "";
  const { children, props } = node as { children?: unknown; props?: Record<string, unknown> };
  return textIn(children) + textIn(props?.children) + textIn(props?.source);
}

function worldOf(on: On): void {
  mock.clock(on);
  mock.env(on, { HOME: "/home/me" });
  on("session.cwd", () => ({ value: "/work" }));
}
