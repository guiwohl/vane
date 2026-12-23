import type { ElementTable, RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import { displayWidth } from "../../shared/text-width";
import type { ReplyLook } from "../markdown/reply-look";
import type { ChartInk } from "./charts/ink";
import { paintChart } from "./charts/paint";
import type { Diagram } from "./diagram";
import { DIAGRAM_PADDING } from "./diagram";
import { artRows, listRows } from "./diagram-paint";
import type { InkRun } from "./ink-run";

type Drawable = Exclude<Diagram, { kind: "failed" }>;

type DiagramSpec = {
  key: string;
  diagram: Drawable;
  width: number;
  look: ReplyLook;
  copyButton: RenderElement;
  copyWidth: number;
};

type Drawing = { title: string; unit: string; rows: InkRun[][] };

const UNIT_GAP = "  ";
const COPY_GAP = 2;

export function diagramView(ui: ElementTable, spec: DiagramSpec): RenderElement {
  const { Box, Text } = ui;
  const { key, look, copyButton, copyWidth } = spec;
  const room = spec.width - DIAGRAM_PADDING;
  const { title, unit, rows } = drawingOf(spec.diagram, room, look);
  const heading = displayWidth(`${title}${UNIT_GAP}${unit}`) + COPY_GAP + copyWidth;
  const width = Math.min(room, Math.max(heading, ...rows.map(rowWidth)));
  return (
    <Box key={key} flexDirection="column" alignSelf="flex-start" paddingX={DIAGRAM_PADDING / 2}>
      <Box flexDirection="row" width={width} columnGap={COPY_GAP}>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text>
            <Text weight="bold" color={look.prose}>
              {title}
            </Text>
            {unit === "" ? null : (
              <Text color={look.muted}>{title === "" ? unit : `${UNIT_GAP}${unit}`}</Text>
            )}
          </Text>
        </Box>
        {copyButton}
      </Box>
      <Box flexDirection="column">{rows.map((runs, y) => rowView(ui, runs, `${key}.${y}`))}</Box>
    </Box>
  );
}

function drawingOf(diagram: Drawable, room: number, look: ReplyLook): Drawing {
  if (diagram.kind === "art")
    return { title: diagram.title, unit: "", rows: artRows(diagram.art, look) };
  if (diagram.kind === "list") {
    const note = [{ text: diagram.note, color: look.muted }];
    return { title: diagram.title, unit: "", rows: [...listRows(diagram.lines, look), note] };
  }
  const { chart } = diagram;
  return {
    title: chart.title,
    unit: chart.kind === "xy" ? chart.unit : "",
    rows: paintChart(chart, room, chartInk(look)),
  };
}

function chartInk(look: ReplyLook): ChartInk {
  return {
    text: look.prose,
    strong: look.strong === palette.userText ? look.prose : look.strong,
    quiet: look.muted,
    grid: look.rule,
    hues: look.hues,
  };
}

function rowView({ Text }: ElementTable, runs: InkRun[], key: string): RenderElement {
  return (
    <Text key={key}>
      {runs.length === 0
        ? " "
        : runs.map((run, r) => (
            <Text
              key={`r${r}`}
              color={run.color}
              backgroundColor={run.background}
              weight={run.isBold === true ? "bold" : undefined}
              inverse={run.isInverse}
            >
              {run.text}
            </Text>
          ))}
    </Text>
  );
}

function rowWidth(runs: InkRun[]): number {
  return displayWidth(runs.map(({ text }) => text).join(""));
}
