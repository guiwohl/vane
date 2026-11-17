import { atom, read, update } from "claude-code";
import type { EngineInterface, On, SessionMessage } from "claude-code";

import type { CallRecord, StartedCall } from "../types";
import { AGENTS_TAB } from "./agents-tab";
import { callDetails } from "./call-detail";
import { callList } from "./call-list";
import { recordOf, recordsOf } from "./call-lookup";
import { failureText } from "./command-failure";
import { PANE } from "./pane-tab";
import { isShownTab } from "./shown-tab";

const callsAtom = atom({ plugin: "vane-code-mode", key: "calls" } as const, [] as CallRecord[]);
const runningAtom = atom(
  { plugin: "vane-code-mode", key: "running" } as const,
  [] as StartedCall[],
);
const openCallAtom = atom(
  { plugin: "vane-code-mode", key: "openCall" } as const,
  null as string | null,
);
const openGroupAtom = atom(
  { plugin: "vane-code-mode", key: "openGroup" } as const,
  null as string[] | null,
);
const openAgentAtom = atom(
  { plugin: "vane-code-mode", key: "openAgent" } as const,
  null as string | null,
);

export function registerCallOverlay(on: On): void {
  on("command.run", { command: "session" }, async ($, e, next) => {
    try {
      await update($, openCallAtom, () => null);
      await update($, openGroupAtom, () => null);
      return await next(e);
    } catch (error) {
      const text = failureText(error);
      $.ui.log(text, { to: "debug" });
      return { text };
    }
  });

  on("ui.close", { id: PANE }, async ($, e, next) => {
    if (e.origin.kind !== "person") return next(e);
    if ((await read($, openCallAtom)) !== null) {
      await update($, openCallAtom, () => null);
      return { value: undefined };
    }
    if ((await read($, openGroupAtom)) !== null) {
      await update($, openGroupAtom, () => null);
      return { value: undefined };
    }
    if (isShownTab(AGENTS_TAB.id) && (await read($, openAgentAtom)) !== null) {
      await update($, openAgentAtom, () => null);
      return { value: undefined };
    }
    return next(e);
  });

  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e, next) => {
    const [openCallId, openGroupIds] = await Promise.all([
      read($, openCallAtom),
      read($, openGroupAtom),
    ]);
    if (openCallId === null && openGroupIds === null) return next(e);
    const [calls, messages, running] = await Promise.all([
      read($, callsAtom),
      messagesOf($),
      read($, runningAtom),
    ]);
    const ui = $.ui.resolve(e);
    const call = openCallId === null ? undefined : recordOf(calls, messages, openCallId);
    if (call) {
      return callDetails(ui, call, {
        width: e.props.bodyColumns,
        offset: e.props.scroll.offset,
        bodyRows: e.props.scroll.bodyRows,
        isRunning: running.some((one) => one.callId === call.id),
        closeCall: () => void update($, openCallAtom, () => null),
      });
    }
    const group = recordsOf(calls, messages, openGroupIds ?? []);
    if (group.length === 0) return next(e);
    return callList(ui, group, {
      width: e.props.bodyColumns,
      offset: e.props.scroll.offset,
      bodyRows: e.props.scroll.bodyRows,
      runningIds: running.map((one) => one.callId),
      openCall: (id) => void update($, openCallAtom, () => id),
      closeList: () => void update($, openGroupAtom, () => null),
    });
  });
}

async function messagesOf($: EngineInterface): Promise<SessionMessage[]> {
  const agentId = await read($, openAgentAtom);
  const [main, agent] = await Promise.all([
    $.session.messages(),
    agentId === null ? [] : $.session.messages({ agentId }),
  ]);
  return [...main, ...(Array.isArray(agent) ? agent : [])];
}
