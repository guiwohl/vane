import { atom, read, update } from "claude-code";
import type { EngineInterface, On } from "claude-code";

import type { ChatAgent } from "../../../types";
import { targetOf } from "../../shared/tools";
import {
  callEnded,
  callStarted,
  NO_AGENTS,
  reconciled,
  spawned,
  turnEnded,
  turnStarted,
} from "./model";
import { safeLine, safeText } from "./safe-text";

const ANY = /./;

const chatAgentsAtom = atom({ plugin: "vane", key: "chatAgents" } as const, NO_AGENTS);

const STATUS_BY_REASON = {
  answer: "done",
  aborted: "stopped",
  refusal: "failed",
  error: "failed",
} as const;

export function trackAgents(on: On): void {
  on("agent.spawn", { subagentType: ANY }, async ($, e, next) => {
    const at = await $.clock.now();
    const spawn = await next(e);
    if (spawn.agentId === undefined) return spawn;
    const id = spawn.agentId;
    const name = safeLine(e.name ?? "") || safeLine(e.description) || e.subagentType;
    await record($, (agents) => spawned(agents, { id, name, at }));
    return spawn;
  });

  on("turn.start", { agentId: ANY, turnId: ANY }, async ($, e, next) => {
    const { agentId } = e;
    if (agentId !== undefined) {
      const at = await $.clock.now();
      await record($, (agents) => turnStarted(agents, agentId, at));
    }
    return next(e);
  });

  on("turn.complete", { turnId: ANY }, async ($, e, next) => {
    const at = await $.clock.now();
    const { agentId } = e;
    if (agentId === undefined) {
      const listed = await $.agent.list();
      await record($, (agents) => reconciled(agents, listed, at));
    } else {
      const end = { agentId, status: STATUS_BY_REASON[e.reason], answer: safeText(e.answer), at };
      await record($, (agents) => turnEnded(agents, end));
    }
    return next(e);
  });

  on("tool.call", { tool: ANY }, async ($, e, next) => {
    const { agentId } = e;
    if (agentId === undefined) return next(e);
    const callId = e.tool_use_id;
    const call = { agentId, callId, tool: safeLine(e.tool), target: safeLine(targetOf(e)) };
    await record($, (agents) => callStarted(agents, call));
    try {
      return await next(e);
    } finally {
      await record($, (agents) => callEnded(agents, agentId, callId));
    }
  });

  on("classic.SessionStart", { source: "clear" }, async ($, e, next) => {
    await record($, () => NO_AGENTS);
    return next(e);
  });
}

async function record(
  $: EngineInterface,
  change: (agents: ChatAgent[]) => ChatAgent[],
): Promise<void> {
  const before = await read($, chatAgentsAtom);
  if (change(before) === before) return;
  await update($, chatAgentsAtom, change);
}
