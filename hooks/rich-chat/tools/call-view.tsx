import type { RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import type { ActivityLook, Ui } from "./activity-look";
import type { CallActivity } from "./call-activity";
import { callDetail } from "./call-detail";
import type { DetailBlock } from "./call-detail";
import { resultFact } from "./call-facts";
import { agentLine, shortPath, targetText, wordsOf } from "./call-words";
import { diffView } from "./diff-view";
import { disclosure, quietDisclosure } from "./disclosure";
import type { Cue } from "./disclosure";
import { DURATION_CELLS, durationCell } from "./duration-cell";
import type { Elapsed } from "./duration-cell";
import { lineCount, lineCountText } from "./file-changes";
import { printable } from "./printable";
import { textBlock } from "./text-block";

export type Room = { width: number; columns: number };

const NESTING_CELLS = 2;
const ROW_MAX_CELLS = 100;
const VERB_CELLS = 9;
const FACT_CELLS = 14;
const ROW_FURNITURE_CELLS = 6;

const STATE_GLYPH = { running: "●", done: "✓", failed: "✗", stopped: "–" } as const;

export function stateCue(state: CallActivity["state"], look: ActivityLook): Cue {
  const color = { running: look.accent, failed: look.fills.failed };
  return {
    glyph: STATE_GLYPH[state],
    color: state === "running" || state === "failed" ? color[state] : palette.muted,
  };
}

export function rowWidth({ width }: Room): number {
  return Math.min(width, ROW_MAX_CELLS);
}

export function elapsedOf(call: CallActivity): Elapsed {
  if (call.startedAt === null) return null;
  if (call.state === "running") return { kind: "live", startedAt: call.startedAt };
  return call.endedAt === null ? null : { kind: "took", ms: call.endedAt - call.startedAt };
}

export function callList(
  ui: Ui,
  calls: CallActivity[],
  look: ActivityLook,
  room: Room,
): RenderElement {
  const { Box } = ui;
  return (
    <Box flexDirection="column" marginLeft={NESTING_CELLS}>
      {calls.map((call) => callRow(ui, call, look, narrower(room)))}
    </Box>
  );
}

export function detailView(
  ui: Ui,
  call: CallActivity,
  look: ActivityLook,
  room: Room,
): RenderElement {
  const { Box } = ui;
  const inner = narrower(narrower(room));
  const blocks = callDetail(call, targetCells(rowWidth(room)));
  const calls = call.script?.calls ?? [];
  return (
    <Box flexDirection="column" marginBottom={1}>
      {calls.length > 0 ? callList(ui, calls, look, room) : null}
      <Box
        flexDirection="column"
        rowGap={1}
        marginLeft={NESTING_CELLS * 2}
        marginTop={calls.length > 0 && blocks.length > 0 ? 1 : 0}
      >
        {blocks.map((block) => blockView(ui, block, look, inner))}
        {call.script === null ? null : scriptCode(ui, call, look, inner)}
      </Box>
    </Box>
  );
}

function callRow(ui: Ui, call: CallActivity, look: ActivityLook, room: Room): RenderElement {
  const { Box, Text } = ui;
  const key = `call:${call.id}`;
  const isOpen = look.openKeys.has(key);
  const isFailed = call.state === "failed";
  const width = rowWidth(room);
  const cue = stateCue(call.state, look);
  return (
    <Box key={`row:${call.id}`} flexDirection="column">
      <Box flexDirection="row" width={width}>
        {disclosure(ui, {
          id: key,
          isOpen,
          width: width - DURATION_CELLS,
          onPress: () => look.toggle(key),
          children: (
            <Box flexDirection="row" columnGap={1} flexGrow={1}>
              <Box flexShrink={0}>
                <Text color={cue.color}>{cue.glyph}</Text>
              </Box>
              <Box width={VERB_CELLS} flexShrink={0}>
                <Text color={palette.muted}>{wordsOf(call.tool).done}</Text>
              </Box>
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Text color={look.fills.prose} wrap="truncate-end">
                  {call.flying === null ? targetText(call, look.places) : agentLine(call.flying)}
                </Text>
              </Box>
              <Box width={FACT_CELLS} flexShrink={0} justifyContent="flex-end">
                <Text color={isFailed ? look.fills.failed : palette.muted} wrap="truncate-end">
                  {resultFact(call)}
                </Text>
              </Box>
            </Box>
          ),
        })}
        {durationCell(ui, call.id, elapsedOf(call))}
      </Box>
      {isOpen ? detailView(ui, call, look, room) : null}
    </Box>
  );
}

function blockView(ui: Ui, block: DetailBlock, look: ActivityLook, room: Room): RenderElement {
  const { Box, Text } = ui;
  const { fills } = look;
  if (block.kind === "note")
    return (
      <Text key={block.key} color={palette.muted}>
        {block.text}
      </Text>
    );
  const fold = {
    id: `full:${block.key}`,
    isFull: look.openKeys.has(`full:${block.key}`),
    onPress: () => look.toggle(`full:${block.key}`),
  };
  if (block.kind === "text")
    return (
      <Box key={block.key}>
        {textBlock(ui, { text: block.text, look: block.look, width: room.width, fills, fold })}
      </Box>
    );
  const { change, isNamed } = block;
  return (
    <Box key={block.key} flexDirection="column">
      {isNamed ? (
        <Text color={palette.muted} wrap="truncate-start">
          {`${shortPath(change.filePath, look.places)}  ${lineCountText(lineCount([change]))}`}
        </Text>
      ) : null}
      {change.hunks.length === 0 ? (
        <Text color={palette.muted}>No line changes</Text>
      ) : (
        diffView(ui, change.hunks, { ...room, fills, fold })
      )}
    </Box>
  );
}

function scriptCode(
  ui: Ui,
  { id, input }: CallActivity,
  look: ActivityLook,
  room: Room,
): RenderElement | null {
  const { Box } = ui;
  if (typeof input.code !== "string") return null;
  const key = `code:${id}`;
  const isOpen = look.openKeys.has(key);
  const block = {
    kind: "text",
    key: `source:${id}`,
    text: printable(input.code).trim(),
    look: { language: "javascript" },
  } as const;
  return (
    <Box key={key} flexDirection="column">
      {quietDisclosure(ui, {
        id: key,
        isOpen,
        width: room.width,
        label: "Code",
        onPress: () => look.toggle(key),
      })}
      {isOpen ? blockView(ui, block, look, room) : null}
    </Box>
  );
}

function targetCells(width: number): number {
  return width - VERB_CELLS - FACT_CELLS - DURATION_CELLS - ROW_FURNITURE_CELLS;
}

function narrower(room: Room): Room {
  return { ...room, width: room.width - NESTING_CELLS };
}
