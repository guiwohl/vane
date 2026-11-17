import type { RunningCall } from "../types";
import { directoryOf } from "./agents-place";
import { runningCalls } from "./transcript-calls";
import type { TranscriptCall } from "./transcript-calls";

export function runningCallsOf(calls: TranscriptCall[]): RunningCall[] {
  return runningCalls(calls).map((call) => ({
    callId: call.id,
    tool: call.tool,
    target: call.target,
  }));
}

export function isBackgroundSpawn(parentCalls: TranscriptCall[], agentId: string): boolean {
  return parentCalls.some(
    (call) => call.agentId === agentId && call.input.run_in_background === true,
  );
}

export function firstDirectory(calls: TranscriptCall[]): string | undefined {
  return calls.map((call) => directoryOf(call.input)).find((directory) => directory !== undefined);
}
