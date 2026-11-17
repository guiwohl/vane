import { describe, expect, test } from "claude-code/testing";
import type { SessionMessage, ToolUseSummary } from "claude-code";

import {
  completedTurnCalls,
  finishedCalls,
  runningCalls,
  transcriptCalls,
} from "../hooks/transcript-calls";

describe("tool calls read from a transcript", () => {
  test("TC0 an Agent tool use keeps the id of the agent it spawned", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "t1", tool: "Agent", input: {}, agentId: "agent-1" }]),
    ]);

    expect(calls[0]?.agentId).toBe("agent-1");
  });

  test("TC1 a tool use that carries its outcome is one finished call with its name, input, target and output", () => {
    const calls = transcriptCalls([
      assistant([
        {
          tool_use_id: "t1",
          tool: "Read",
          input: { file_path: "/work/a.ts" },
          text: "contents",
          result: { type: "text" },
        },
      ]),
    ]);

    expect(calls).toEqual([
      {
        id: "t1",
        tool: "Read",
        input: { file_path: "/work/a.ts" },
        target: "/work/a.ts",
        stage: "finished",
        isErrored: false,
        outputText: "contents",
        result: { type: "text" },
      },
    ]);
  });

  test("TC2 a tool use answered by a later tool result is finished with that result's text and error flag", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "t1", tool: "Bash", input: { command: "false" } }]),
      {
        role: "user",
        text: "",
        toolUses: [],
        toolResults: [{ tool_use_id: "t1", text: "exit 1", isError: true }],
      },
    ]);

    expect(calls.map((call) => [call.stage, call.isErrored, call.outputText])).toEqual([
      ["finished", true, "exit 1"],
    ]);
  });

  test("TC3 a tool use with no outcome yet is running with empty output", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "t1", tool: "Bash", input: { command: "sleep 9" } }]),
    ]);

    expect(calls.map((call) => [call.stage, call.outputText, call.target])).toEqual([
      ["running", "", "sleep 9"],
    ]);
  });

  test("TC4 finishedCalls and runningCalls split a list by stage and keep the order", () => {
    const calls = transcriptCalls([
      assistant([
        { tool_use_id: "t1", tool: "Read", input: {}, text: "a" },
        { tool_use_id: "t2", tool: "Bash", input: {} },
        { tool_use_id: "t3", tool: "Grep", input: {}, text: "b" },
      ]),
    ]);

    expect(finishedCalls(calls).map((call) => call.id)).toEqual(["t1", "t3"]);
    expect(runningCalls(calls).map((call) => call.id)).toEqual(["t2"]);
  });

  test("TC5 a refused read of a transcript has no calls", () => {
    expect(transcriptCalls({ deny: "agent a1 is gone" })).toEqual([]);
  });

  test("TC6 the REPL call and the calls it made are all listed, in transcript order", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "r1", tool: "REPL", input: { code: "await file('a')" } }]),
      assistant([{ tool_use_id: "r1-read", tool: "Read", input: { file_path: "/a" }, text: "x" }]),
    ]);

    expect(calls.map((call) => call.tool)).toEqual(["REPL", "Read"]);
  });

  test("TC7 a tool use that reports an error is a failed call", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "t1", tool: "Bash", input: {}, text: "boom", isError: true }]),
    ]);

    expect(calls.map((call) => call.isErrored)).toEqual([true]);
  });
  test("TC8 a call made inside Code Mode never gets a result, so a later message finishes it with empty output", () => {
    const calls = transcriptCalls([
      assistant([{ tool_use_id: "repl_1", tool: "Bash", input: { command: "ls" } }]),
      assistant([{ tool_use_id: "repl_2", tool: "Bash", input: { command: "pwd" } }]),
    ]);

    expect(calls.map((call) => [call.id, call.stage, call.isErrored, call.outputText])).toEqual([
      ["repl_1", "finished", false, ""],
      ["repl_2", "running", false, ""],
    ]);
    expect(calls[0]?.result).toBeUndefined();
  });

  test("TC9 at the end of the turn an unanswered call in the last message is finished too", () => {
    const calls = completedTurnCalls([
      assistant([{ tool_use_id: "repl_1", tool: "Bash", input: { command: "ls" } }]),
    ]);

    expect(calls.map((call) => call.stage)).toEqual(["finished"]);
  });

  test("TC10 at the end of the turn a call with a real outcome keeps it", () => {
    const calls = completedTurnCalls([
      assistant([{ tool_use_id: "t1", tool: "Bash", input: {}, text: "boom", isError: true }]),
    ]);

    expect(calls.map((call) => [call.isErrored, call.outputText])).toEqual([[true, "boom"]]);
  });
});

function assistant(toolUses: ToolUseSummary[]): SessionMessage {
  return { role: "assistant", text: "", toolUses };
}
