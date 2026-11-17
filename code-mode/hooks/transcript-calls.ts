import type { SessionMessage } from "claude-code";

import { targetOf } from "./tools";

export type TranscriptCallStage = "running" | "finished";

export type TranscriptCall = {
  id: string;
  tool: string;
  input: Record<string, unknown>;
  target: string;
  stage: TranscriptCallStage;
  agentId?: string;
  isErrored: boolean;
  outputText: string;
  result: unknown;
};

export type TranscriptRead = SessionMessage[] | { deny: string };

type Outcome = { text: string; isError: boolean; result: unknown };

type TurnPhase = "midTurn" | "complete";

export function transcriptCalls(read: TranscriptRead): TranscriptCall[] {
  return callsInPhase(read, "midTurn");
}

export function completedTurnCalls(read: TranscriptRead): TranscriptCall[] {
  return callsInPhase(read, "complete");
}

function callsInPhase(read: TranscriptRead, phase: TurnPhase): TranscriptCall[] {
  if (!Array.isArray(read)) return [];
  const outcomes = outcomesById(read);
  const lastIndex = read.length - 1;
  return read.flatMap((message, index) =>
    message.toolUses.map((use): TranscriptCall => {
      const outcome = outcomes.get(use.tool_use_id);
      const hasMovedOn = phase === "complete" || index < lastIndex;
      return {
        id: use.tool_use_id,
        tool: use.tool,
        input: use.input,
        target: targetOf(use.input),
        stage: outcome === undefined && !hasMovedOn ? "running" : "finished",
        ...(use.agentId !== undefined && { agentId: use.agentId }),
        isErrored: outcome?.isError ?? false,
        outputText: outcome?.text ?? "",
        result: outcome?.result,
      };
    }),
  );
}

export function finishedCalls(calls: TranscriptCall[]): TranscriptCall[] {
  return calls.filter((call) => call.stage === "finished");
}

export function runningCalls(calls: TranscriptCall[]): TranscriptCall[] {
  return calls.filter((call) => call.stage === "running");
}

function outcomesById(messages: SessionMessage[]): Map<string, Outcome> {
  const outcomes = new Map<string, Outcome>();
  for (const message of messages) {
    for (const use of message.toolUses) {
      if (use.text === undefined) continue;
      outcomes.set(use.tool_use_id, {
        text: use.text,
        isError: use.isError === true,
        result: use.result,
      });
    }
    for (const answer of message.toolResults ?? [])
      outcomes.set(answer.tool_use_id, {
        text: answer.text,
        isError: answer.isError,
        result: answer.result,
      });
  }
  return outcomes;
}
