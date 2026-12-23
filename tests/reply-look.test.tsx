import { describe, expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import { replyLook } from "../hooks/rich-chat/markdown/reply-look";
import { palette } from "../hooks/shared/palette";
import { accentOf } from "../hooks/shared/session-color";
import { childrenOf, collect, findText, textOf } from "./draw-tree";
import type { Node } from "./draw-tree";

const NO_COLOR = accentOf("default");
const GREEN = accentOf("green");
const PROSE_LIMIT = 100;
const FULL_AT_180 = 175;
const LONG = "word ".repeat(60).trim();
const FENCE = "```";

describe("colours without /color", () => {
  test("marks are muted and small headings use the text colour", () => {
    expect(replyLook(NO_COLOR).accent).toBe(palette.muted);
    expect(replyLook(NO_COLOR).strong).toBe(palette.text);
  });

  test("a chosen colour still wins", () => {
    expect(replyLook(GREEN).accent).toBe(GREEN);
    expect(replyLook(GREEN).strong).toBe(GREEN);
  });

  test("a level 3 heading, a bullet and a number are drawn in those colours", async ($) => {
    const tree = await replyAt($, "### Small\n\n- item\n\n1. first");

    expect(findText(tree, "Small")?.props?.color).toBe(palette.text);
    expect(collect(tree, "Text").some(isMuted("• "))).toBe(true);
    expect(collect(tree, "Text").some(isMuted("1. "))).toBe(true);
  });

  test("the bar of a code block is muted, not the invisible border colour", async ($) => {
    const tree = await replyAt($, `${FENCE}ts\nconst a = 1\n${FENCE}`);

    expect(collect(tree, "Text").some(isMuted("▌"))).toBe(true);
  });

  test("a note alert is the permission colour and differs from a warning", () => {
    const { alert } = replyLook(NO_COLOR);

    expect(alert.note).toBe("permission");
    expect(alert.warning).toBe("warning");
  });
});

describe("headings", () => {
  test("levels 1 and 2 are bold text with no box and no line", async ($) => {
    const tree = await replyAt($, "# Title\n\ntext\n\n## Part\n\ntext");

    expect(collect(tree, "Box").some((box) => box.props?.borderStyle !== undefined)).toBe(false);
    expect(textOf(tree)).not.toContain("━");
    expect(findText(tree, "Part")?.props?.weight).toBe("bold");
  });

  test("a heading has more space above it than below, except at the top", async ($) => {
    const tree = await replyAt($, "# Title\n\ntext\n\n## Part\n\ntext");
    const [title, , part] = childrenOf(tree);

    expect(title?.props?.marginTop).toBe(0);
    expect(part?.props?.marginTop).toBe(1);
  });
});

describe("readable width", () => {
  const prose: [string, string][] = [
    ["a paragraph", LONG],
    ["a list", `- ${LONG}`],
    ["a quote", `> ${LONG}`],
    ["a heading", `## ${LONG}`],
    ["an alert of prose", `> [!NOTE]\n> ${LONG}`],
  ];

  for (const [name, text] of prose)
    test(`${name} stops at 100 columns`, async ($) => {
      expect(await blockWidthAt($, text, 180)).toBe(PROSE_LIMIT);
      expect(await blockWidthAt($, text, 80)).toBe(75);
    });

  test("code and an alert that holds code keep the full width", async ($) => {
    const code = `${FENCE}ts\nconst a = 1\n${FENCE}`;
    const alert = ["[!NOTE]", ...code.split("\n")].map((line) => `> ${line}`).join("\n");

    expect(await blockWidthAt($, code, 180)).toBe(FULL_AT_180);
    expect(await blockWidthAt($, alert, 180)).toBe(FULL_AT_180);
  });

  test("a wide table may pass 100 columns", async ($) => {
    const cells = `| ${LONG} | ${LONG} |`;
    const tree = await replyAt($, `| A | B |\n| --- | --- |\n${cells}`, 180);
    const top = collect(tree, "Text")
      .map(textOf)
      .find((line) => line.startsWith("┌"));

    expect(top!.length).toBeGreaterThan(PROSE_LIMIT);
  });

  test("the message of the user stops at 100 columns", async ($) => {
    const ui = await $.ui.mount({
      plugin: "vane",
      surface: "terminal",
      component: "UserMessage",
      props: { text: LONG, origin: { kind: "composer" }, isExpanded: false },
      viewport: { columns: 180, rows: 40 },
    });

    expect(((await ui.drawn()) as Node).props?.width).toBe(PROSE_LIMIT);
  });
});

describe("notes", () => {
  test("a summary of the work between calls is muted like a note", async ($) => {
    const text = "Read **two** `files` and [a link](https://example.com)";
    const ui = await $.ui.mount({
      plugin: "vane",
      surface: "terminal",
      component: "AssistantMessage",
      props: { text, isFirstOfReply: true, isSummary: true },
      viewport: { columns: 120, rows: 40 },
    });

    const colours = collect((await ui.drawn()) as Node, "Text").map((node) => node.props?.color);

    expect(new Set(colours)).toEqual(new Set([palette.muted]));
  });
});

function isMuted(text: string): (node: Node) => boolean {
  return (node) => node.props?.color === palette.muted && textOf(node) === text;
}

async function blockWidthAt($: Engine, text: string, columns: number): Promise<unknown> {
  return childrenOf(await replyAt($, text, columns))[0]?.props?.width;
}

async function replyAt($: Engine, text: string, columns = 120): Promise<Node> {
  const ui = await $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "AssistantMessage",
    props: { text, isFirstOfReply: true },
    viewport: { columns, rows: 40 },
  });
  return await ui.drawn();
}
