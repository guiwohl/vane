import { describe, expect, test } from "claude-code/testing";

import type { InkRun } from "../hooks/rich-chat/diagrams/ink-run";
import type { ChartInk } from "../hooks/rich-chat/diagrams/charts/ink";
import { paintChart } from "../hooks/rich-chat/diagrams/charts/paint";
import { parseChart } from "../hooks/rich-chat/diagrams/charts/parse";
import { roundScale } from "../hooks/rich-chat/diagrams/charts/scale";
import { drawDiagram } from "../hooks/rich-chat/diagrams/diagram";
import { displayWidth } from "../hooks/shared/text-width";
import { collect, diagramRows, textOf } from "./draw-tree";

const WIDTHS = [36, 76, 116];
const NARROW = 36;
const WIDE = 76;
const INK: ChartInk = {
  text: "ink",
  strong: "strong",
  quiet: "quiet",
  grid: "grid",
  hues: ["hue0", "hue1", "hue2"],
};
const MANY = Array.from({ length: 31 }, (_, i) => i + 1);
const SOURCES: Record<string, string> = {
  bar: xy("x-axis [Q1, Q2, Q3, Q4]", "bar [42, 58.5, 97, 71]"),
  negative: xy("x-axis [Jan, Feb, Mar]", "bar [12, -8, 20]"),
  "negative horizontal": xy("x-axis [Jan, Feb, Mar]", "bar [12, -8, 20]", "horizontal"),
  "all negative": xy("x-axis [Jan, Feb]", "bar [-3, -8]", "horizontal"),
  zero: xy("x-axis [a, b]", "bar [0, 0]"),
  grouped: xy("x-axis [Q1, Q2, Q3]", 'bar "Plan" [40, 60, 80]\nbar "Actual" [35, 66, 91]'),
  mixed: xy("x-axis [a, b, c]", 'bar "Sold" [40, 60, 80]\nline "Target" [35, 66, 91]'),
  line: xy("x-axis [Mon, Tue, Wed]", "line [120, 90, 230]"),
  lines: xy("x-axis [Mon, Tue, Wed]", 'line "Free" [1, 5, 9]\nline "Paid" [9, 5, 1]'),
  "single point": xy("x-axis [Now]", "line [42]"),
  "long labels": xy(
    'x-axis ["Authentication and session handling", "Search indexing pipeline"]',
    "bar [42, 18]",
  ),
  "many bars": xy(`x-axis [${MANY.join()}]`, `bar [${MANY.join()}]`),
  "very many bars": xy("", `bar [${Array.from({ length: 200 }, (_, i) => i).join()}]`),
  "number range": xy('x-axis "seconds" 0 --> 60', `line [${MANY.join()}]`),
  "wide characters": xy("x-axis [漢字, テスト]", "bar [3, 4]", "horizontal"),
  pie: 'pie showData title Time\n"Build" : 60\n"Tests" : 120\n"Lint" : 20',
};

describe("chart shapes", () => {
  for (const [name, source] of Object.entries(SOURCES))
    test(`C1 ${name} is drawn inside every width`, () => {
      for (const width of WIDTHS) {
        const lines = linesOf(source, width);
        expect(lines.length).toBeGreaterThan(1);
        for (const line of lines) expect(displayWidth(line)).toBeLessThanOrEqual(width);
      }
    });

  test("C2 every bar carries its value and the highest one alone is emphasised", () => {
    const runs = rowsOf(SOURCES.bar!, WIDE).flat();
    const text = linesOf(SOURCES.bar!, WIDE).join("\n");

    for (const value of ["42", "58.5", "97", "71"]) expect(text).toContain(value);
    expect(runs.filter((run) => run.isBold).map((run) => run.text.trim())).toEqual(["97"]);
    expect(new Set(runs.filter(isBar).map((run) => run.color))).toEqual(
      new Set(["strong", "quiet"]),
    );
  });

  test("C3 horizontal bars are proportional to an eighth of a cell", () => {
    const lines = linesOf(xy("x-axis [a, b]", "bar [100, 50]", "horizontal"), WIDE);
    const [full, half] = lines.filter((line) => line.includes("█")).map(barEighths);

    expect(Math.abs(full! / 2 - half!)).toBeLessThanOrEqual(1);
  });

  test("C4 a negative bar hangs from the baseline with an inverse cap", () => {
    const rows = rowsOf(xy("x-axis [a, b]", "bar [10, -7]"), WIDE);
    const baseline = rows.findIndex((row) => row.some(({ text }) => text.includes("▔")));

    expect(rows[baseline]!.some(isBar)).toBe(true);
    expect(
      rows
        .slice(baseline)
        .flat()
        .some(({ isInverse }) => isInverse),
    ).toBe(true);
  });

  test("C5 several series have their own hue and are named", () => {
    for (const name of ["grouped", "mixed", "lines"]) {
      const runs = rowsOf(SOURCES[name]!, WIDE).flat();
      const colours = new Set(runs.map(({ color }) => color));
      expect(colours.has("hue0") && colours.has("hue1")).toBe(true);
    }
    expect(linesOf(SOURCES.lines!, WIDE).join("\n")).toMatch(/● Free 9[\s\S]*■ Paid 1/);
  });

  test("C6 bars whose labels do not fit become rows that keep each label whole", () => {
    expect(linesOf(SOURCES["long labels"]!, NARROW)).toContain(
      "Authentication and session handling",
    );
  });

  test("C7 pie slices are sorted with right aligned shares under one strip", () => {
    const [strip, gap, ...slices] = linesOf(SOURCES.pie!, WIDE);

    expect(strip).toMatch(/^[█▉]+$/);
    expect(gap).toBe("");
    expect(slices.map((line) => line.slice(0, 17))).toEqual([
      "Tests  60%  120  ",
      "Build  30%   60  ",
      "Lint   10%   20  ",
    ]);
  });
});

describe("chart scale", () => {
  test("C8 ticks are round and cover the data", () => {
    expect(roundScale({ from: 0, to: 97 }).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(roundScale({ from: -14.5, to: 20 }).ticks).toEqual([-20, -10, 0, 10, 20]);
    expect(roundScale({ from: 0, to: 0.3 }).ticks.at(-1)).toBe(0.3);
  });
});

describe("chart source", () => {
  test("C9 titles, quoted commas, axis titles and ranges are read", () => {
    const chart = parseChart(
      'xychart-beta\n  title "Sales"\n  x-axis "When" ["Q1, 2026", feb]\n  y-axis "units" 0 --> 10\n  bar [3, +4.5]',
    );

    expect(chart).toMatchObject({
      title: "Sales",
      unit: "units",
      xTitle: "When",
      categories: ["Q1, 2026", "feb"],
      yRange: { from: 0, to: 10 },
      series: [{ kind: "bar", values: [3, 4.5] }],
    });
  });

  test("C10 a line that repeats the bars is drawn once", () => {
    const chart = parseChart(xy("", "bar [1, 2]\nline [1, 2]"));

    expect(chart?.kind === "xy" && chart.series).toHaveLength(1);
  });

  test("C11 a chart that cannot be read is not a chart", () => {
    expect(parseChart("xychart-beta\n  bar [1, two]")).toBeUndefined();
    expect(parseChart('pie\n  "Dogs" : -3')).toBeUndefined();
    expect(drawDiagram('pie\n  "Dogs" : -3', WIDE).kind).toBe("failed");
  });
});

describe("chart in a reply", () => {
  test("C12 a chart has its title, its rows and a copy button", async ($) => {
    const ui = await $.ui.mount({
      plugin: "vane",
      surface: "terminal",
      component: "AssistantMessage",
      props: {
        text: `\`\`\`mermaid\n${SOURCES.negative!.replace("\n", '\ntitle "Margin fell"\n')}\n\`\`\``,
        isFirstOfReply: true,
      },
      viewport: { columns: 80, rows: 24 },
    });
    const tree = await ui.drawn();

    expect(collect(tree, "Text").some((node) => textOf(node) === "Margin fell")).toBe(true);
    expect(diagramRows(tree).join("\n")).toContain("Feb");
    expect(await ui.find({ type: "Button" })).toBeDefined();
  });
});

function xy(axis: string, series: string, orientation = ""): string {
  return ["xychart-beta " + orientation, axis, series].join("\n");
}

function rowsOf(source: string, width: number): InkRun[][] {
  const chart = parseChart(source);
  if (chart === undefined) throw new Error("not read as a chart");
  return paintChart(chart, width, INK);
}

function linesOf(source: string, width: number): string[] {
  return rowsOf(source, width).map((runs) => runs.map(({ text }) => text).join(""));
}

function isBar({ text }: InkRun): boolean {
  return text.includes("█");
}

function barEighths(line: string): number {
  const partial = " ▏▎▍▌▋▊▉";
  return [...line].reduce(
    (sum, char) => sum + (char === "█" ? 8 : Math.max(0, partial.indexOf(char))),
    0,
  );
}
