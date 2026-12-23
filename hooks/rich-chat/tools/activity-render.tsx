import { atom, memberOf, read, update } from "claude-code";
import type { EngineInterface, On, RenderElement, ResolveInput } from "claude-code";

import type { ChatFlow, ChatScript } from "../../../types";
import { fillsFor, palette } from "../../shared/palette";
import { homeFolder } from "../../shared/paths";
import { ENGINE_DEFAULT_GREY, accentOf } from "../../shared/session-color";
import { isAgentCall, withAgent } from "../agents/agent-row";
import { NO_AGENTS } from "../agents/model";
import { columnsOf, contentWidth } from "../layout";
import type { ActivityLook } from "./activity-look";
import { activityView } from "./activity-view";
import {
  POLL_TOOL,
  SCRIPT_TOOL,
  callActivity,
  innerActivity,
  scriptActivity,
} from "./call-activity";
import type { CallActivity, CallRow } from "./call-activity";
import type { Places } from "./call-words";
import { INNER_CALL_PREFIX, isShownInScript } from "./script-ledger";

const NATIVE_TOOLS = new Set(["AskUserQuestion", "ExitPlanMode"]);
const LEFT_BAR_CELLS = 1;
const SPACED_ROWS = 1;
const TIGHT_ROWS = 0;
const NO_FLOW: ChatFlow = { notes: [], tightRows: [] };

const themeAtom = atom({ plugin: "vane", key: "theme" } as const, "dark");
const sessionColorAtom = atom({ plugin: "vane", key: "sessionColor" } as const, "default");
const chatOpenAtom = atom({ plugin: "vane", key: "chatOpen" } as const, [] as string[]);
const chatCallAtom = atom({ plugin: "vane", key: "chatCall" } as const, null);
const chatInnerAtom = atom({ plugin: "vane", key: "chatInner" } as const, null);
const chatOutcomeAtom = atom({ plugin: "vane", key: "chatOutcome" } as const, null);
const chatScriptsAtom = atom({ plugin: "vane", key: "chatScripts" } as const, [] as ChatScript[]);

const chatFlowAtom = atom({ plugin: "vane", key: "chatFlow" } as const, NO_FLOW);
const chatAgentsAtom = atom({ plugin: "vane", key: "chatAgents" } as const, NO_AGENTS);

type RowEvent = ResolveInput & { requestId: string; viewport?: { columns: number } };

export function renderActivity(on: On): void {
  on("ui.render", { component: "ToolGroup" }, ($, e, next) =>
    e.props.isExpanded ? next(e) : drawActivity($, e, e.props.calls),
  );

  on("ui.render", { component: "ToolUse" }, ($, e, next) =>
    e.props.isExpanded === true || NATIVE_TOOLS.has(e.props.tool)
      ? next(e)
      : drawActivity($, e, [e.props]),
  );

  on("ui.render", { component: "ToolResult" }, ($, e, next) => {
    if (e.props.isExpanded === true || NATIVE_TOOLS.has(e.props.tool)) return next(e);
    const { Box } = $.ui.resolve(e);
    return <Box />;
  });
}

async function drawActivity(
  $: EngineInterface,
  e: RowEvent,
  rows: readonly CallRow[],
): Promise<RenderElement> {
  const ui = $.ui.resolve(e);
  const { Box } = ui;
  const shown = await rowsToShow($, rows);
  if (shown.length === 0) return <Box />;
  const rowId = rows[0]?.tool_use_id ?? e.requestId;
  const [calls, look] = await Promise.all([
    Promise.all(shown.map((row) => activityOf($, row))),
    lookOf($, rowId, shown[0]?.tool_use_id ?? ""),
  ]);
  const columns = columnsOf(e);
  return activityView(ui, calls, look, { width: contentWidth(columns) + LEFT_BAR_CELLS, columns });
}

async function rowsToShow($: EngineInterface, rows: readonly CallRow[]): Promise<CallRow[]> {
  const relevant = rows.filter((row) => row.tool !== POLL_TOOL || row.isErrored);
  if (!relevant.some((row) => row.tool_use_id?.startsWith(INNER_CALL_PREFIX))) return relevant;
  const scripts = await read($, chatScriptsAtom);
  return relevant.filter((row) => !isShownInScript(scripts, row.tool_use_id ?? ""));
}

async function activityOf($: EngineInterface, row: CallRow): Promise<CallActivity> {
  const id = row.tool_use_id ?? "";
  if (row.tool !== SCRIPT_TOOL)
    return withLiveAgent(
      $,
      callActivity(row, await read($, memberOf(chatCallAtom, { requestId: id }))),
    );
  const [scripts, outcome] = await Promise.all([
    read($, chatScriptsAtom),
    read($, memberOf(chatOutcomeAtom, { requestId: id })),
  ]);
  const script = scripts.find((one) => one.id === id) ?? null;
  const calls = await Promise.all((script?.calls ?? []).map((call) => innerCall($, call.id)));
  return scriptActivity(row, { script, outcome, calls: calls.filter((call) => call !== null) });
}

async function innerCall($: EngineInterface, id: string): Promise<CallActivity | null> {
  const [inner, timing] = await Promise.all([
    read($, memberOf(chatInnerAtom, { requestId: id })),
    read($, memberOf(chatCallAtom, { requestId: id })),
  ]);
  const call = innerActivity(id, inner, timing);
  return call === null ? null : withLiveAgent($, call);
}

async function withLiveAgent($: EngineInterface, call: CallActivity): Promise<CallActivity> {
  if (!isAgentCall(call)) return call;
  const [agents, places] = await Promise.all([read($, chatAgentsAtom), placesOf($)]);
  return withAgent(call, agents, places);
}

async function placesOf($: EngineInterface): Promise<Places> {
  const [cwd, home, userProfile] = await Promise.all([
    $.session.cwd(),
    $.env.get("HOME"),
    $.env.get("USERPROFILE"),
  ]);
  return { cwd, home: homeFolder(home, userProfile) };
}

async function lookOf($: EngineInterface, rowId: string, firstId: string): Promise<ActivityLook> {
  const openRow = memberOf(chatOpenAtom, { requestId: rowId });
  const [theme, sessionColor, open, flow, places] = await Promise.all([
    read($, themeAtom),
    read($, sessionColorAtom),
    read($, openRow),
    read($, chatFlowAtom),
    placesOf($),
  ]);
  return {
    fills: fillsFor(theme),
    accent: runningColor(sessionColor),
    gapAbove: flow.tightRows.includes(firstId) ? TIGHT_ROWS : SPACED_ROWS,
    places,
    openKeys: new Set(open),
    toggle: (key) =>
      void update($, openRow, (keys) =>
        keys.includes(key) ? keys.filter((one) => one !== key) : [...keys, key],
      ),
  };
}

function runningColor(sessionColor: string): string {
  const accent = accentOf(sessionColor);
  return accent === ENGINE_DEFAULT_GREY ? palette.tool : accent;
}
