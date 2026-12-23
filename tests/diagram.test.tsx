import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine, Mounted } from "claude-code/testing";
import type { On } from "claude-code";
import { drawDiagram } from "../hooks/rich-chat/diagrams/diagram";
import { textList } from "../hooks/rich-chat/diagrams/diagram-list";
import { artRows } from "../hooks/rich-chat/diagrams/diagram-paint";
import { fillsFor, palette } from "../hooks/shared/palette";
import { replyLook } from "../hooks/rich-chat/markdown/reply-look";
import { accentOf } from "../hooks/shared/session-color";
import { diagramPanels, diagramRows, drawnRowsOf } from "./draw-tree";

type Reply = Mounted<"terminal", "AssistantMessage">;

const FENCE = "```";
const WIDE = 220;
const NARROW = 80;
const TINY = 20;

const OWNER_FLOWCHART = [
  "flowchart LR",
  "  G[grilling] --> S[spec.md]",
  "  S --> P[plan mode: plan]",
  "  P --> X[ExitPlanMode → Plannotator HTML]",
  "  X -->|approved| T[TaskCreate per plan task + blockedBy]",
  "  T --> W[agents work, TaskUpdate status]",
].join("\n");
const SEQUENCE = [
  "sequenceDiagram",
  "  participant U as User",
  "  participant A as API",
  "  U->>A: request data",
  "  A-->>U: response, ok",
].join("\n");
const GREEN = accentOf("green");
const TANGLED_FLOWCHART = [
  "flowchart TD",
  "  A[a] --> B[b]",
  "  B --> C[c]",
  "  C --> A",
  "  C --> D[d]",
  "  D --> E[e]",
  "  E --> B",
  "  E --> F[f]",
].join("\n");

describe("flowchart placements", () => {
  const placements: [string, (block: string) => string][] = [
    ["top level", (block) => block],
    ["after a heading", (block) => `## What I suggest\n\n${block}`],
    ["after a heading, no blank line", (block) => `## What I suggest\n${block}`],
    ["indented by 2", (block) => indented(block, 2)],
    ["indented by 4", (block) => indented(block, 4)],
    ["inside a list item", (block) => `- first step\n${indented(block, 2)}\n- second step`],
    ["inside a numbered item", (block) => `1. first step\n${indented(block, 3)}`],
  ];

  for (const [name, place] of placements) {
    test(`D1 the owner flowchart is drawn as a diagram: ${name}`, async ($) => {
      const ui = await mountReply($, place(mermaid(OWNER_FLOWCHART)), WIDE);

      const rows = await drawnRows(ui);
      expect(await ui.find({ type: "Code" })).toBeUndefined();
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatch(/^┌─+┐ +┌/);
      expect(rows[1]).toMatch(
        /grilling.*►.*spec\.md.*►.*plan mode: plan.*►.*Plannotator HTML.*approved.*►.*blockedBy.*►.*TaskUpdate status/,
      );
      expect(rows[2]).toMatch(/^└─+┘ +└/);
    });
  }

  test("D2 at 80 columns the flowchart is drawn top-down with wrapped labels", async ($) => {
    const ui = await mountReply($, mermaid(OWNER_FLOWCHART), NARROW);

    const rows = await drawnRows(ui);
    expect(await ui.find({ type: "Code" })).toBeUndefined();
    expect(rows.filter((row) => row.includes("▼"))).toHaveLength(5);
    expect(rows.filter((row) => row.includes("┌"))).toHaveLength(6);
    expect(rows.every((row) => (row.match(/┌/g) ?? []).length <= 1)).toBe(true);
    const exitRow = rows.findIndex((row) => row.includes("ExitPlanMode"));
    expect(rows[exitRow + 1]).toContain("Plannotator HTML");
  });

  test("D3 at 20 columns the flowchart is a readable list of edges, not a drawing", async ($) => {
    const ui = await mountReply($, mermaid(OWNER_FLOWCHART), TINY);

    const rows = await drawnRows(ui);
    expect(await ui.find({ type: "Code" })).toBeUndefined();
    expect(rows).toHaveLength(6);
    expect(rows[0]).toBe("grilling → spec.md");
    expect(rows[5]).toMatch(/^Listed because the drawing needs \d+ columns$/);
    expect(rows.join("")).not.toMatch(/[┌└│├►▼]/);
  });
});

describe("streaming", () => {
  test("D4 the block is a code card while chunks arrive and a diagram once the fence closes", async ($) => {
    const full = mermaid(OWNER_FLOWCHART);
    const lines = full.split("\n");
    const ui = await mountReply($, lines.slice(0, 3).join("\n"), WIDE);

    for (let end = 4; end < lines.length; end++) {
      await ui.redraw({ text: lines.slice(0, end).join("\n"), isFirstOfReply: true });
      expect(await ui.find({ type: "Code" })).toBeDefined();
    }
    await ui.redraw({ text: full, isFirstOfReply: true });

    const rows = await drawnRows(ui);
    expect(await ui.find({ type: "Code" })).toBeUndefined();
    expect(rows[0]).toMatch(/^┌─+┐ +┌/);
    expect(rows[1]).toMatch(/grilling.*►.*spec\.md/);
  });

  test("D5 a completed block is built once per width and source", () => {
    const first = drawDiagram(OWNER_FLOWCHART, WIDE);

    expect(drawDiagram(OWNER_FLOWCHART, WIDE)).toBe(first);
  });
});

describe("other diagram kinds", () => {
  test("D6 a sequenceDiagram is drawn with its participants above and below and an arrow per message", async ($) => {
    const ui = await mountReply($, mermaid(SEQUENCE), NARROW);

    const rows = await drawnRows(ui);
    expect(await ui.find({ type: "Code" })).toBeUndefined();
    expect(rows[0]).toMatch(/^┌─+┐ +┌─+┐$/);
    expect(rows[1]).toMatch(/^│ User │ +│ API │$/);
    expect(rows.at(-1)).toMatch(/^└─+┘ +└─+┘$/);
    expect(rows.at(-2)).toMatch(/^│ User │ +│ API │$/);
    const request = rows.findIndex((row) => row.includes("request data"));
    const response = rows.findIndex((row) => row.includes("response, ok"));
    expect(rows[request + 1]).toMatch(/─+►/);
    expect(rows[response + 1]).toMatch(/◄╌+/);
  });

  test("D8 a sequenceDiagram at 20 columns is a list of messages with participant names", () => {
    const diagram = drawDiagram(SEQUENCE, TINY);

    expect(diagram.kind === "list" && diagram.lines).toEqual([
      "User → API: request data",
      "API → User: response, ok",
    ]);
  });
});

describe("failure", () => {
  test("D9 an unsupported diagram keeps its source in a code card with one line giving the reason", async ($) => {
    const ui = await mountReply($, mermaid("gantt\n  title Pets"), WIDE);

    expect((await ui.find({ type: "Code" }))?.props.source).toContain("title Pets");
    expect(
      await ui.find({
        type: "Text",
        text: 'diagram could not be drawn: Invalid mermaid header: "gantt"',
      }),
    ).toBeDefined();
  });

  test("D10 an empty block says it is empty", () => {
    expect(drawDiagram("   ", WIDE)).toEqual({ kind: "failed", reason: "the diagram is empty" });
  });

  test("D11 a state, class or er diagram that is too wide is listed as relations", () => {
    const listed: [string, string[]][] = [
      [
        "stateDiagram-v2\n  [*] --> Waiting_for_input\n  Waiting_for_input --> [*] : stop",
        ["start → Waiting_for_input", "Waiting_for_input → end: stop"],
      ],
      [
        "classDiagram\n  LongAnimalName <|-- DuckWithLongName",
        ["DuckWithLongName → LongAnimalName: extends"],
      ],
      [
        "erDiagram\n  CUSTOMER_ACCOUNT ||--o{ ORDER_HISTORY : places",
        ["CUSTOMER_ACCOUNT → ORDER_HISTORY: places"],
      ],
    ];

    for (const [source, lines] of listed) {
      const diagram = drawDiagram(source, TINY);
      expect(diagram.kind === "list" && diagram.lines).toEqual(lines);
    }
  });

  test("D28 a state diagram names its start and end and keeps labels off the borders", () => {
    const art = drawnArt(
      "stateDiagram-v2\n  [*] --> Idle\n  Idle --> Done : finish\n  Done --> [*]",
    );

    expect(art).toMatch(/● start[\s\S]*Idle[\s\S]*Done[\s\S]*◉ end/);
    expect(art).not.toMatch(/─finish─/);
    expect(drawnArt("stateDiagram-v2\n  A --> B")).not.toMatch(/start|end/);
  });

  test("D27 a front matter title heads the drawing and the copy button returns the source", async ($) => {
    const source = "---\ntitle: Release path\n---\nflowchart LR\n  A[Build] --> B[Ship]";
    const ui = await mountReply($, mermaid(source), NARROW);

    expect(await ui.find({ type: "Text", text: /Release path/ })).toBeDefined();
    expect((await drawnRows(ui)).join("\n")).toMatch(/Build.*►.*Ship/);
    expect(await ui.find({ type: "Button" })).toBeDefined();
  });
});

describe("edge lists", () => {
  test("D12 labels, spoken labels, chains, shapes and skipped lines", () => {
    const source = [
      "graph TD",
      "  subgraph box [Part]",
      "  A((Start)) -- yes --> B{Choice} --> C[Done]",
      "  end",
      '  B -.->|no| D["Retry, later"]',
      "  style A fill:#f9f",
    ].join("\n");

    expect(textList(source)).toEqual([
      "Start → Choice (yes)",
      "Choice → Done",
      "Choice → Retry, later (no)",
    ]);
  });
});

describe("colour and fixes", () => {
  test("D13 under /color green every arrow character is the session colour", async ($, on) => {
    worldOf(on, "green");

    const ui = await mountReply($, mermaid(OWNER_FLOWCHART), WIDE);

    const arrows = await runColors(ui, /[►◄▲▼]/);
    expect(arrows.length).toBeGreaterThan(0);
    expect(new Set(arrows)).toEqual(new Set([GREEN]));
  });

  test("D17 a node has one border colour, its name is bold and an edge label is not", () => {
    const look = replyLook(null);
    const runs = artRows(drawnArt("flowchart LR\n  A[Build] -->|ok| B[Ship]"), look).flat();
    const runOf = (text: string) => runs.find((run) => run.text.trim() === text);

    expect(runOf("Build")?.isBold).toBe(true);
    expect(runOf("ok")?.isBold).toBeUndefined();
    const borders = runs.filter(({ text }) => text.includes("┌"));
    expect(new Set(borders.map(({ color }) => color))).toEqual(new Set([look.hues[0]]));
  });

  test("D24 a flowchart and a sequence diagram float on the terminal with no fill", async ($) => {
    for (const source of [OWNER_FLOWCHART, SEQUENCE]) {
      const ui = await mountReply($, mermaid(source), WIDE);

      const panels = diagramPanels(await ui.drawn());
      expect(panels).toHaveLength(1);
      const rows = drawnRowsOf(panels[0]!);
      expect(rows.length).toBeGreaterThan(0);
      expect(panels[0]!.props?.backgroundColor).toBeUndefined();
      expect(rows.map((row) => row.props?.backgroundColor)).toEqual(rows.map(() => undefined));
    }
  });

  test("D25 an edge label keeps all its letters on a one-way and a two-way arrow", () => {
    for (const arrow of ["-->", "<-->"]) {
      const art = drawnArt(`flowchart LR\n  A{Tool call?} ${arrow}|request| B[Run tool]`, WIDE);

      expect(art).toContain("request");
    }
  });

  test("D26 under a light or ansi theme the diagram text takes the terminal colour, not the theme text key", () => {
    const look = replyLook(accentOf("green"), fillsFor("light-ansi"));

    const runs = artRows(drawnArt(SEQUENCE, WIDE), look).flat();

    const colours = new Set(runs.map(({ color }) => color));
    expect(colours.has(palette.text)).toBe(false);
  });

  test("D18 no drawn diagram holds the emoji-prone arrows", () => {
    for (const source of [OWNER_FLOWCHART, SEQUENCE]) {
      expect(drawnArt(source, WIDE)).not.toMatch(/[▶◀]/);
    }
  });

  test("D20 an edge label written after a space is drawn", () => {
    expect(drawnArt("flowchart LR\n  A --> |yes| B")).toContain("yes");
  });
});

describe("cyclic flowchart", () => {
  test("D22 a flowchart whose edges cannot all be routed is drawn as an edge list", () => {
    const diagram = drawDiagram(TANGLED_FLOWCHART, WIDE);

    expect(diagram.kind).toBe("list");
    expect(diagram.kind === "list" && diagram.lines).toContain("c → a");
  });
});

describe("decision nodes", () => {
  test("D23 a decision node is a closed box and no arrow starts inside its border", () => {
    const art = drawnArt(
      "flowchart LR\n  Request --> Valid{Valid?}\n  Valid -->|yes| Process\n  Valid -->|no| Reject",
      180,
    );

    expect(art).not.toContain("◇");
    expect(art).not.toMatch(/│ ├─/);
    expect(art).toMatch(/│ Valid\? ├─+yes─►/);
    expect(art).toMatch(/└─+┬─+┘/);
    expect(art).toContain("yes");
    expect(art).toContain("no");
  });
});

function drawnArt(source: string, columns = NARROW): string {
  const diagram = drawDiagram(source, columns);
  if (diagram.kind !== "art") throw new Error(`not drawn: ${diagram.kind}`);
  return diagram.art;
}

async function drawnRows(ui: Reply): Promise<string[]> {
  return diagramRows(await ui.drawn());
}

function worldOf(on: On, colorName: string): void {
  mock.env(on, { HOME: "/h/u" });
  on("state.get", (_$, e, next) =>
    e.key === "sessionColor" ? { value: { value: colorName, version: 1 } } : next(e),
  );
}

async function runColors(ui: Reply, text: RegExp): Promise<unknown[]> {
  const nodes = await ui.findAll({ type: "Text" });
  return nodes
    .filter(
      (node) => node.children.every((child) => typeof child === "string") && text.test(node.text),
    )
    .map((node) => node.props.color);
}

function indented(block: string, spaces: number): string {
  return block
    .split("\n")
    .map((line) => " ".repeat(spaces) + line)
    .join("\n");
}

function mermaid(source: string): string {
  return [`${FENCE}mermaid`, source, FENCE].join("\n");
}

function mountReply($: Engine, text: string, columns: number) {
  return $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "AssistantMessage",
    props: { text, isFirstOfReply: true },
    viewport: { columns, rows: 24 },
  });
}
