import type { RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import type { ActivityLook, Ui } from "./activity-look";
import { activitySummary } from "./activity-summary";
import type { ActivitySummary } from "./activity-summary";
import type { CallActivity } from "./call-activity";
import { workSpan } from "./call-facts";
import { callList, detailView, rowWidth, stateCue } from "./call-view";
import type { Room } from "./call-view";
import { disclosure } from "./disclosure";
import { DURATION_CELLS, durationCell } from "./duration-cell";
import type { Elapsed } from "./duration-cell";
import { failureReason } from "./failure-reason";

const LINE_KEY = "activity";
const LEFT_CELLS = 1;
const TEXT_CELLS = 2;

export function activityView(
  ui: Ui,
  calls: CallActivity[],
  look: ActivityLook,
  room: Room,
): RenderElement {
  const { Box } = ui;
  const summary = activitySummary(calls, look.places);
  const isOpen = look.openKeys.has(LINE_KEY);
  const width = rowWidth(room);
  return (
    <Box
      flexDirection="column"
      marginTop={look.gapAbove}
      marginLeft={LEFT_CELLS}
      width={room.width}
    >
      <Box flexDirection="row" width={width}>
        {disclosure(ui, {
          id: LINE_KEY,
          isOpen,
          width: width - DURATION_CELLS,
          closedCue: summary.state === "settled" ? undefined : stateCue(summary.state, look),
          onPress: () => look.toggle(LINE_KEY),
          children: summaryText(ui, summary, look),
        })}
        {durationCell(ui, LINE_KEY, elapsedOfAll(calls))}
      </Box>
      {summary.state === "failed" && !isOpen ? reasonLine(ui, summary.culprit, width) : null}
      {isOpen ? openedView(ui, calls, look, room) : null}
    </Box>
  );
}

function openedView(ui: Ui, calls: CallActivity[], look: ActivityLook, room: Room): RenderElement {
  const [only] = calls;
  if (calls.length === 1 && only !== undefined) return detailView(ui, only, look, room);
  return callList(ui, calls, look, room);
}

function summaryText(ui: Ui, summary: ActivitySummary, look: ActivityLook): RenderElement {
  const { Text } = ui;
  const { state, lead, rest } = summary;
  const leadColor = {
    running: look.fills.prose,
    failed: look.fills.failed,
    settled: palette.muted,
  }[state];
  return (
    <Text wrap="truncate-end">
      <Text color={leadColor}>{lead}</Text>
      <Text color={palette.muted}>{rest}</Text>
    </Text>
  );
}

function reasonLine(ui: Ui, culprit: CallActivity, width: number): RenderElement | null {
  const { Box, Text } = ui;
  const reason = failureReason(culprit);
  if (reason === "") return null;
  return (
    <Box paddingLeft={TEXT_CELLS} width={width}>
      <Text color={palette.muted} wrap="truncate-end">
        {reason}
      </Text>
    </Box>
  );
}

function elapsedOfAll(calls: CallActivity[]): Elapsed {
  const starts = calls
    .filter((call) => call.state === "running")
    .map((call) => call.startedAt)
    .filter((startedAt) => startedAt !== null);
  if (starts.length > 0) return { kind: "live", startedAt: Math.min(...starts) };
  const span = workSpan(calls);
  return span === null ? null : { kind: "took", ms: span.ms };
}
