import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";
import type { On } from "claude-code";

import { relative, slashed } from "../hooks/hud/repo-radar/register";
import { stepOf } from "../hooks/rich-chat/agents/step";
import type { CallActivity } from "../hooks/rich-chat/tools/call-activity";
import { resultFact } from "../hooks/rich-chat/tools/call-facts";
import { shortPath } from "../hooks/rich-chat/tools/call-words";
import { homeFolder, isInside, relativePath } from "../hooks/shared/paths";
import { transcriptSearch } from "../hooks/shared/transcript-search";
import type { ChatAgent } from "../types";

const HOME = "C:\\Users\\me";
const CWD = "C:\\work\\shop";
const TRANSCRIPT = "C:\\Users\\me\\.claude\\projects\\shop\\s.jsonl";
const COLOR_ENTRY = '"type":"agent-color"';
const NARROW_CELLS = 24;

describe("windows paths", () => {
  test("a path in the project is shown from the project", () => {
    expect(relativePath("C:\\work\\shop\\src\\cart.ts", CWD)).toBe("src\\cart.ts");
    expect(relativePath("c:/work/shop/src/cart.ts", CWD)).toBe("src/cart.ts");
    expect(relativePath("C:\\cart.ts", "C:\\")).toBe("cart.ts");
  });

  test("a folder whose name only starts the same is outside", () => {
    expect(isInside("C:\\work\\shop-old\\cart.ts", CWD)).toBe(false);
    expect(relativePath("C:\\work\\shop-old\\cart.ts", CWD)).toBe("C:\\work\\shop-old\\cart.ts");
  });

  test("a path in the home folder starts with a tilde", () => {
    const places = { cwd: CWD, home: HOME };
    expect(shortPath("C:\\Users\\me\\notes.md", places)).toBe("~\\notes.md");
    expect(shortPath("D:\\data\\notes.md", places)).toBe("D:\\data\\notes.md");
  });

  test("paths of other systems still tell upper case from lower case", () => {
    expect(relativePath("/work/a.ts", "/work")).toBe("a.ts");
    expect(relativePath("/Work/a.ts", "/work")).toBe("/Work/a.ts");
    expect(shortPath("/home/me/a.ts", { cwd: "/work", home: "/home/me" })).toBe("~/a.ts");
  });

  test("the home folder is the Windows one, whatever Git Bash says", () => {
    expect(homeFolder("/c/Users/me", HOME)).toBe(HOME);
    expect(homeFolder("/home/me", undefined)).toBe("/home/me");
    expect(homeFolder(undefined, undefined)).toBe("");
  });

  test("a long path of a subagent is cut between folders", () => {
    const target = "packages\\checkout\\src\\cart.ts";
    const agent = { calls: [{ tool: "Read", target }] } as unknown as ChatAgent;
    expect(stepOf(agent, NARROW_CELLS)).toBe("Read …\\src\\cart.ts");
  });
});

describe("transcript search", () => {
  test("windows searches with findstr and no quotes in the pattern", () => {
    expect(transcriptSearch(COLOR_ENTRY, TRANSCRIPT)).toEqual([
      "findstr",
      "/R",
      "/C:.type.:.agent-color.",
      TRANSCRIPT,
    ]);
  });

  test("other systems keep grep", () => {
    expect(transcriptSearch(COLOR_ENTRY, "/s.jsonl")).toEqual([
      "grep",
      "-a",
      COLOR_ENTRY,
      "/s.jsonl",
    ]);
  });
});

describe("repo radar on windows", () => {
  test("a tool's path lands under the root git names", () => {
    const root = "C:/work/shop";
    expect(relative("C:\\work\\shop\\src\\cart.ts", root)).toBe("src/cart.ts");
    expect(relative("c:\\Work\\shop\\src\\", root)).toBe("src");
    expect(relative("src\\cart.ts", root)).toBe("src/cart.ts");
    expect(relative("D:\\other\\cart.ts", root)).toBeUndefined();
    expect(relative("C:\\work\\shop", root)).toBeUndefined();
  });

  test("a repository on a network share or at the root of a drive keeps its files", () => {
    expect(relative("\\\\server\\share\\shop\\a.ts", "//server/share/shop")).toBe("a.ts");
    expect(relative("D:\\src\\a.ts", "D:/")).toBe("src/a.ts");
  });

  test("a folder without git is named the same way", () => {
    expect(slashed(CWD)).toBe("C:/work/shop");
    expect(slashed("/work/odd\\name")).toBe("/work/odd\\name");
  });
});

describe("tool row on windows", () => {
  test("the row shows the path from the project", async ($, on) => {
    worldOf(on);
    expect(await rowOf($, "C:\\work\\shop\\src\\cart.ts")).toContain("src\\\\cart.ts");
    expect(await rowOf($, "C:\\work\\shop\\src\\cart.ts")).not.toContain("work");
  });

  test("the row shortens the home folder", async ($, on) => {
    worldOf(on);
    expect(await rowOf($, "C:\\Users\\me\\notes.md")).toContain("~\\\\notes.md");
  });
});

describe("PowerShell calls", () => {
  const call = {
    id: "p1",
    tool: "PowerShell",
    input: {},
    state: "done",
    output: { stdout: "one\ntwo", stderr: "" },
    script: null,
  } as unknown as CallActivity;

  test("the row counts the lines as it does for Bash", () => {
    expect(resultFact(call)).toBe("2 lines");
    expect(resultFact(call)).toBe(resultFact({ ...call, tool: "Bash" }));
  });
});

function worldOf(on: On): void {
  mock.clock(on);
  mock.env(on, { USERPROFILE: HOME });
  on("session.cwd", () => ({ value: CWD }));
}

async function rowOf($: Engine, filePath: string): Promise<string> {
  const call = { tool: "Read", tool_use_id: "t1", input: { file_path: filePath }, output: "one" };
  const row = await $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "ToolGroup",
    requestId: "group",
    props: { calls: [call] as never, isActive: false, isExpanded: false },
    viewport: { columns: 120, rows: 40 },
  });
  const drawn = JSON.stringify(await row.drawn());
  await row.unmount();
  return drawn;
}
