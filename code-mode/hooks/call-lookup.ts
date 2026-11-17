import type { SessionMessage } from "claude-code";

import type { CallRecord } from "../types";
import { callRecord } from "./activity-calls";
import { UNMEASURED_MS } from "./activity-track";
import { targetOf } from "./tools";

type ToolUse = SessionMessage["toolUses"][number];

export function recordsOf(
  calls: CallRecord[],
  messages: SessionMessage[],
  ids: readonly string[],
): CallRecord[] {
  const uses = messages.flatMap((message) => message.toolUses);
  return ids.flatMap((id) => {
    const stored = calls.find((call) => call.id === id);
    if (stored) return [stored];
    const use = uses.find((one) => one.tool_use_id === id);
    return use ? [rebuilt(use)] : [];
  });
}

export function recordOf(
  calls: CallRecord[],
  messages: SessionMessage[],
  callId: string,
): CallRecord | undefined {
  return recordsOf(calls, messages, [callId])[0];
}

function rebuilt(use: ToolUse): CallRecord {
  const entry = {
    id: use.tool_use_id,
    tool: use.tool,
    target: targetOf(use.input),
    ms: use.durationMs ?? UNMEASURED_MS,
    isErrored: use.isError === true,
    added: 0,
    removed: 0,
  };
  return callRecord(use.input, entry, { text: use.text }, undefined);
}
