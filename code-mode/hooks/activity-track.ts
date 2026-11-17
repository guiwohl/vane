import { atom, memberOf, update } from "claude-code";
import type { EngineInterface, On, TurnCompleteInput } from "claude-code";

import type { Activity, AgentEdit, CallRecord, StartedCall, TurnStats } from "../types";
import { callRecord } from "./activity-calls";
import { emptyRing, recordSample } from "./series-ring";
import {
  afterMainTurn,
  emptySpend,
  rentRowOf,
  SPEND_SESSIONS_KEY,
  withRent,
  withSession,
} from "./spend-model";
import { isEditTool } from "./tools";
import {
  completedTurnCalls,
  finishedCalls,
  runningCalls,
  transcriptCalls,
} from "./transcript-calls";
import type { TranscriptCall, TranscriptRead } from "./transcript-calls";

const KEPT_CALLS = 50;
const KEPT_ACTIVITY = 400;
const KEPT_RECORDED_IDS = 8192;
const KEPT_AGENT_EDITS = 400;
export const UNMEASURED_MS = -1;

const activityAtom = atom({ plugin: "vane-code-mode", key: "activity" } as const, []);
const agentEditsAtom = atom(
  { plugin: "vane-code-mode", key: "agentEdits" } as const,
  [] as AgentEdit[],
);
const seriesAtom = atom({ plugin: "vane-code-mode", key: "series" } as const, emptyRing());
const callsAtom = atom({ plugin: "vane-code-mode", key: "calls" } as const, [] as CallRecord[]);
const runningAtom = atom(
  { plugin: "vane-code-mode", key: "running" } as const,
  [] as StartedCall[],
);
const recordedIdsAtom = atom(
  { plugin: "vane-code-mode", key: "recordedCallIds" } as const,
  { ids: [], fresh: [] } as RecordedIds,
);
const turnStatsAtom = atom({ plugin: "vane-code-mode", key: "turnStats" } as const, null);

const spendAtom = atom({ plugin: "vane-code-mode", key: "spend" } as const, emptySpend());

type RecordedIds = { ids: string[]; fresh: string[] };

let turnActivity: Activity[] = [];

export function trackActivity(on: On): void {
  on("turn.start", ($, e, next) => {
    turnActivity = [];
    return next(e);
  });

  on("turn.step", async function* ($, e, next) {
    const step = yield* next(e);
    await refreshCalls($, e.agentId, transcriptCalls);
    return step;
  });

  on("turn.complete", async ($, e, next) => {
    await refreshCalls($, e.agentId, completedTurnCalls);
    if (e.agentId !== undefined) return next(e);
    const stats = turnStats(turnActivity);
    await update($, memberOf(turnStatsAtom, { requestId: String(e.durationMs) }), () => stats);
    await recordTurn($);
    await recordMainSpend($, e);
    return next(e);
  });
}

async function refreshCalls(
  $: EngineInterface,
  agentId: string | undefined,
  callsOf: (read: TranscriptRead) => TranscriptCall[],
): Promise<void> {
  const transcript =
    agentId === undefined ? await $.session.messages() : await $.session.messages({ agentId });
  const calls = callsOf(transcript);
  const endedAt = await $.clock.now();
  const unrecorded = await unrecordedCalls($, finishedCalls(calls));
  if (agentId !== undefined) {
    if (unrecorded.length > 0) await recordAgentCalls($, agentId, unrecorded, endedAt);
    return;
  }
  await recordRunning($, runningCalls(calls), endedAt);
  if (unrecorded.length > 0) await recordMainCalls($, unrecorded, endedAt);
}

async function unrecordedCalls(
  $: EngineInterface,
  calls: TranscriptCall[],
): Promise<TranscriptCall[]> {
  const { fresh } = await update($, recordedIdsAtom, ({ ids }) => {
    const known = new Set(ids);
    const added = calls.map((call) => call.id).filter((id) => !known.has(id));
    return { ids: [...ids, ...added].slice(-KEPT_RECORDED_IDS), fresh: added };
  });
  const added = new Set(fresh);
  return calls.filter((call) => added.has(call.id));
}

async function recordRunning(
  $: EngineInterface,
  calls: TranscriptCall[],
  startedAt: number,
): Promise<void> {
  await update($, runningAtom, (list) =>
    calls.map(
      (call) =>
        list.find((started) => started.callId === call.id) ?? {
          callId: call.id,
          tool: call.tool,
          target: call.target,
          startedAt,
        },
    ),
  );
}

async function recordMainCalls(
  $: EngineInterface,
  calls: TranscriptCall[],
  endedAt: number,
): Promise<void> {
  const entries = calls.map((call) => activityOf(call, endedAt));
  turnActivity = [...turnActivity, ...entries];
  const cwd = await $.session.cwd();
  await Promise.all([
    update($, callsAtom, (list) =>
      [...list, ...recordsOf(calls, endedAt, undefined)].slice(-KEPT_CALLS),
    ),
    update($, activityAtom, (list) => [...list, ...entries].slice(-KEPT_ACTIVITY)),
    update($, spendAtom, (state) =>
      calls.reduce(
        (current, call) =>
          withRent(
            current,
            rentRowOf({ tool: call.tool, target: call.target, cwd }, call.outputText),
          ),
        state,
      ),
    ),
  ]);
}

async function recordAgentCalls(
  $: EngineInterface,
  agentId: string,
  calls: TranscriptCall[],
  endedAt: number,
): Promise<void> {
  const entries = calls.map((call) => activityOf(call, endedAt));
  const edits = entries.filter((entry) => isEditTool(entry.tool) && !entry.isErrored);
  await Promise.all([
    update($, callsAtom, (list) =>
      [...list, ...recordsOf(calls, endedAt, agentId)].slice(-KEPT_CALLS),
    ),
    update($, agentEditsAtom, (list) =>
      [...list, ...edits.map((entry) => ({ ...entry, agentId }))].slice(-KEPT_AGENT_EDITS),
    ),
  ]);
}

async function recordTurn($: EngineInterface): Promise<void> {
  const [at, usage] = await Promise.all([$.clock.now(), $.session.usage()]);
  await update($, seriesAtom, (ring) =>
    recordSample(ring, { at, startedAt: usage.startedAt, turns: 1 }),
  );
}

async function recordMainSpend($: EngineInterface, e: TurnCompleteInput): Promise<void> {
  if (e.usage === undefined) return;
  const [endedAt, usage] = await Promise.all([$.clock.now(), $.session.usage()]);
  const turn = {
    usage: e.usage,
    context: usage.context.tokens,
    startedAt: endedAt - e.durationMs,
    endedAt,
    fallbackTtl: usage.rateLimits.length > 0 ? "1h" : "5m",
  } as const;
  const state = await update($, spendAtom, (current) => afterMainTurn(current, turn));
  await $.store.set(
    SPEND_SESSIONS_KEY,
    withSession(await $.store.get(SPEND_SESSIONS_KEY), await $.session.id(), state),
  );
}

function recordsOf(
  calls: TranscriptCall[],
  endedAt: number,
  agentId: string | undefined,
): CallRecord[] {
  return calls.map((call) =>
    callRecord(call.input, activityOf(call, endedAt), { text: call.outputText }, agentId),
  );
}

function activityOf(call: TranscriptCall, endedAt: number): Activity {
  const patched = diffstat(call.result);
  const diff =
    patched.added + patched.removed > 0
      ? patched
      : (createdFileStat(call.tool, call.input.content) ?? patched);
  return {
    id: call.id,
    tool: call.tool,
    target: call.target,
    ms: UNMEASURED_MS,
    endedAt,
    isErrored: call.isErrored,
    added: diff.added,
    removed: diff.removed,
  };
}

function createdFileStat(
  tool: string,
  content: unknown,
): { added: number; removed: number } | null {
  if (tool !== "Write" || typeof content !== "string" || content === "") return null;
  return { added: content.replace(/\n$/, "").split("\n").length, removed: 0 };
}

export function diffstat(result: unknown): { added: number; removed: number } {
  const patch = (result as { structuredPatch?: unknown } | null)?.structuredPatch;
  if (!Array.isArray(patch)) return { added: 0, removed: 0 };
  const lines = patch.flatMap((hunk) => {
    const hunkLines = (hunk as { lines?: unknown } | null)?.lines;
    return Array.isArray(hunkLines)
      ? hunkLines.filter((line): line is string => typeof line === "string")
      : [];
  });
  return {
    added: lines.filter((line) => line.startsWith("+")).length,
    removed: lines.filter((line) => line.startsWith("-")).length,
  };
}

function turnStats(activity: Activity[]): TurnStats {
  return {
    reads: activity.filter((entry) => entry.tool === "Read").length,
    commands: activity.filter((entry) => entry.tool === "Bash").length,
    changedFiles: new Set(
      activity
        .filter((entry) => isEditTool(entry.tool) && !entry.isErrored)
        .map((entry) => entry.target),
    ).size,
  };
}
