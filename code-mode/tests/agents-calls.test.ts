import { describe, expect, test } from "claude-code/testing";

import { firstDirectory, isBackgroundSpawn, runningCallsOf } from "../hooks/agents-calls";
import type { TranscriptCall } from "../hooks/transcript-calls";

describe("what a subagent transcript says", () => {
  test("T1 only calls without an outcome are running, with their target", () => {
    const calls = [
      call({ id: "a", stage: "finished" }),
      call({ id: "b", tool: "Read", input: { file_path: "/x" }, target: "/x" }),
    ];

    expect(runningCallsOf(calls)).toEqual([{ callId: "b", tool: "Read", target: "/x" }]);
  });

  test("T2 an agent is background when the Agent call that spawned it asked for it", () => {
    const calls = [
      call({ id: "a", agentId: "one", input: { run_in_background: true } }),
      call({ id: "b", agentId: "two", input: {} }),
    ];

    expect(isBackgroundSpawn(calls, "one")).toBe(true);
    expect(isBackgroundSpawn(calls, "two")).toBe(false);
    expect(isBackgroundSpawn(calls, "three")).toBe(false);
  });

  test("T3 the first call that names an absolute directory gives it", () => {
    const calls = [
      call({ id: "a", input: { command: "ls" } }),
      call({ id: "b", input: { file_path: "/work/src/a.ts" } }),
    ];

    expect(firstDirectory(calls)).toBe("/work/src");
    expect(firstDirectory([])).toBeUndefined();
  });
});

function call(fields: Partial<TranscriptCall> & { id: string }): TranscriptCall {
  return {
    tool: "Bash",
    input: {},
    target: "",
    stage: "running",
    isErrored: false,
    outputText: "",
    result: undefined,
    ...fields,
  };
}
