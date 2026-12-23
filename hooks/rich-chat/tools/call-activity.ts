import type { ChatCall, ChatInner, ChatOutcome, ChatScript } from "../../../types";

export const SCRIPT_TOOL = "REPL" as string;
export const POLL_TOOL = "Poll";

export type Fields = Record<string, unknown>;

type CallState = "running" | "done" | "failed" | "stopped";

export type CallActivity = {
  id: string;
  tool: string;
  input: Fields;
  output: unknown;
  state: CallState;
  startedAt: number | null;
  endedAt: number | null;
  script: { calls: CallActivity[]; outcome: ChatOutcome | null } | null;
  flying: FlyingAgent | null;
};

export type FlyingAgent = { name: string; step: string };

export type CallRow = {
  tool_use_id?: string;
  tool: string;
  input: unknown;
  output?: unknown;
  isRunning: boolean;
  isErrored: boolean;
  isInterrupted: boolean;
};

export type ScriptRecord = {
  script: ChatScript | null;
  outcome: ChatOutcome | null;
  calls: CallActivity[];
};

export function fieldsOf(value: unknown): Fields {
  return typeof value === "object" && value !== null ? (value as Fields) : {};
}

export function callActivity(row: CallRow, timing: ChatCall | null): CallActivity {
  return {
    id: row.tool_use_id ?? row.tool,
    tool: row.tool,
    input: fieldsOf(row.input),
    output: row.output,
    state: rowState(row),
    startedAt: timing?.startedAt ?? null,
    endedAt: timing?.endedAt ?? null,
    script: null,
    flying: null,
  };
}

export function innerActivity(
  id: string,
  inner: ChatInner | null,
  timing: ChatCall | null,
): CallActivity | null {
  if (inner === null) return null;
  const row = {
    ...inner,
    tool_use_id: id,
    isRunning: timing?.endedAt === null,
    isInterrupted: false,
  };
  return callActivity(row, timing);
}

export function scriptActivity(row: CallRow, record: ScriptRecord): CallActivity {
  const { script, calls } = record;
  const outcome = record.outcome ?? directOutcome(row.output);
  const isPending = script !== null && script.endedAt === null && !script.isUnseen;
  const activity: CallActivity = {
    ...callActivity(row, script),
    state: scriptState(row, outcome, isPending),
    script: { calls, outcome },
  };
  const flying = calls.find((call) => call.flying !== null);
  if (flying === undefined || activity.state !== "done") return activity;
  return { ...activity, state: "running", startedAt: flying.startedAt, endedAt: null };
}

export function outcomeOf(output: Fields): ChatOutcome {
  return {
    log: textOf(output.stdout),
    result: textOf(output.result),
    error: textOf(output.error),
  };
}

function directOutcome(output: unknown): ChatOutcome | null {
  const fields = fieldsOf(output);
  return Object.keys(fields).length === 0 || fields.asyncDispatched === true
    ? null
    : outcomeOf(fields);
}

function rowState(row: CallRow): CallState {
  if (row.isRunning) return "running";
  if (row.isInterrupted) return "stopped";
  return row.isErrored ? "failed" : "done";
}

function scriptState(row: CallRow, outcome: ChatOutcome | null, isPending: boolean): CallState {
  const state = rowState(row);
  if (state !== "done") return state;
  if (outcome !== null && outcome.error !== "") return "failed";
  return isPending ? "running" : "done";
}

function textOf(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}
