import type { ElementTable, RenderElement } from "claude-code";

import type { CallRecord } from "../types";
import { UNMEASURED_MS } from "./activity-track";
import { formatDuration } from "./format";
import { button, labelButton, plural, statusDot } from "./pane-kit";
import { paneInk } from "./pane-ink";
import { stickyWindow } from "./sticky-window";
import { TAB_BAR_ROWS } from "./tab-bar";

type Ui = ElementTable;

export type CallListView = {
  width: number;
  offset: number;
  bodyRows: number;
  runningIds: readonly string[];
  openCall: (id: string) => void;
  closeList: () => void;
};

const HEADER_ROWS = 1;

export function callList(ui: Ui, calls: readonly CallRecord[], view: CallListView): RenderElement {
  return stickyWindow(ui, {
    offset: view.offset,
    bodyRows: view.bodyRows,
    rowsAbove: TAB_BAR_ROWS,
    header: headerRow(ui, calls, view),
    headerRows: HEADER_ROWS,
    rows: [...calls],
    drawRows: (visible) => visible.map((call) => callRow(ui, call, view)),
  });
}

function summaryOf(calls: readonly CallRecord[]): string {
  const failed = calls.filter((call) => call.isErrored).length;
  const count = `${calls.length} ${plural("call", calls.length)}`;
  return failed === 0 ? count : `${count} · ${failed} failed`;
}

function headerRow(ui: Ui, calls: readonly CallRecord[], view: CallListView): RenderElement {
  const { Box, Text } = ui;
  return (
    <Box flexDirection="row" columnGap={1} height={HEADER_ROWS}>
      {button(ui, { key: "back", label: "back", onPress: view.closeList })}
      <Text color={paneInk().muted} wrap="truncate-end">
        {summaryOf(calls)}
      </Text>
    </Box>
  );
}

function callRow(ui: Ui, call: CallRecord, view: CallListView): RenderElement {
  const { Box, Text } = ui;
  const status = view.runningIds.includes(call.id) ? "running" : call.isErrored ? "failed" : "done";
  const dot = statusDot(status);
  return (
    <Box key={call.id} flexDirection="row" width={view.width} height={1} columnGap={1}>
      <Box flexShrink={0}>
        <Text color={dot.color} wrap="truncate-end">
          {dot.text}
        </Text>
      </Box>
      <Box flexShrink={0}>
        <Text weight="semibold" color={paneInk().tool} wrap="truncate-end">
          {call.tool}
        </Text>
      </Box>
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        {labelButton(ui, {
          key: `call-${call.id}`,
          label: call.target,
          onPress: () => view.openCall(call.id),
        })}
      </Box>
      <Box flexShrink={0}>
        <Text color={paneInk().muted} wrap="truncate-end">
          {call.ms === UNMEASURED_MS ? "" : formatDuration(call.ms)}
        </Text>
      </Box>
    </Box>
  );
}
