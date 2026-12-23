import { atom, memberOf, read, update } from "claude-code";
import type { EngineInterface, On } from "claude-code";

import { SCRIPT_TOOL } from "../tools/call-activity";
import { hasDetails, isOpen, toggled } from "./details-row";
import {
  addRows,
  forgetRows,
  isToolRowShown,
  knownRows,
  noteGroup,
  noteMessage,
  noteToolRow,
  shownMessageIds,
  toolRowOf,
  unreadRange,
} from "./chat-memory";
import { chatRow, ownerMessagesAbove } from "./previous-message";

const DETAILS_CHORD = "ctrl+x t";
const PREVIOUS_MESSAGE_CHORD = "ctrl+x u";
const ANY = /./;
const SCRIPT_CALLS = { tool: SCRIPT_TOOL as "Bash", tool_use_id: ANY };
const ANY_TEXT = /^/;
const ROWS_TRIED = 5;

const chatOpenAtom = atom({ plugin: "vane", key: "chatOpen" } as const, [] as string[]);
const chatLatestRowAtom = atom({ plugin: "vane", key: "chatLatestRow" } as const, "");

export function registerChatKeys(on: On): void {
  trackLatestRow(on);
  trackScreen(on);
  trackRows(on);

  on("ui.key", { component: "Prompt", key: DETAILS_CHORD }, async ($, e, next) => {
    const latest = await read($, chatLatestRowAtom);
    if (latest === "") return next(e);
    await toggleDetails($, latest);
    return {};
  });

  on("ui.key", { component: "Prompt", key: PREVIOUS_MESSAGE_CHORD }, async ($) => {
    await showPreviousMessage($);
    return {};
  });
}

function trackLatestRow(on: On): void {
  on("tool.call", { tool_use_id: ANY }, async ($, e, next) => {
    if (hasDetails(e)) await update($, chatLatestRowAtom, () => e.tool_use_id);
    return next(e);
  });

  on("tool.call", SCRIPT_CALLS, async ($, e, next) => {
    if (hasDetails(e)) await update($, chatLatestRowAtom, () => e.tool_use_id);
    return next(e);
  });
}

function trackScreen(on: On): void {
  on("ui.render", { component: "UserMessage", requestId: ANY }, (_$, e, next) => {
    noteMessage(e.requestId, e.props.onScreen);
    return next(e);
  });

  on("ui.render", { component: "AssistantMessage", requestId: ANY }, (_$, e, next) => {
    noteMessage(e.requestId, e.props.onScreen);
    return next(e);
  });

  on("ui.render", { component: "ToolGroup", requestId: ANY }, (_$, e, next) => {
    noteToolRow(e.requestId, e.props.onScreen);
    noteGroup(
      e.requestId,
      e.props.calls.map((call) => call.tool_use_id).filter((id) => id !== undefined),
    );
    return next(e);
  });

  on("ui.render", { component: "ToolUse", requestId: ANY }, (_$, e, next) => {
    noteToolRow(e.requestId, e.props.onScreen);
    return next(e);
  });
}

function trackRows(on: On): void {
  on("session.start", { surface: "terminal" }, async ($, e, next) => {
    const started = await next(e);
    await readNewRows($);
    return started;
  });

  on("turn.start", { text: ANY_TEXT }, async ($, e, next) => {
    const started = await next(e);
    if (e.agentId === undefined) await readNewRows($);
    return started;
  });

  on("turn.complete", { reason: ANY }, async ($, e, next) => {
    const completed = await next(e);
    if (e.agentId === undefined) await readNewRows($);
    return completed;
  });
}

async function readNewRows($: EngineInterface): Promise<void> {
  const newer = await $.session.messages(unreadRange());
  if (Array.isArray(newer)) {
    addRows(newer.map(chatRow));
    return;
  }
  forgetRows();
  const kept = await $.session.messages(unreadRange());
  if (Array.isArray(kept)) addRows(kept.map(chatRow));
}

async function toggleDetails($: EngineInterface, callId: string): Promise<void> {
  const { openId, requestId } = toolRowOf(callId);
  const openRow = memberOf(chatOpenAtom, { requestId: openId });
  const keys = await update($, openRow, toggled);
  if (isOpen(keys) && !isToolRowShown(requestId))
    await $.ui.scroll({ to: { requestId }, block: "start" });
}

async function showPreviousMessage($: EngineInterface): Promise<void> {
  const above = ownerMessagesAbove(knownRows(), shownMessageIds());
  for (const requestId of above.slice(0, ROWS_TRIED)) {
    const { deny } = await $.ui.scroll({ to: { requestId }, block: "start" });
    if (deny === undefined) return;
  }
  await readNewRows($);
}
