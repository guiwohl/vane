import { plural } from "../../shared/pane-kit";
import { kindOf } from "../../shared/tools";
import { POLL_TOOL, fieldsOf } from "./call-activity";
import type { CallActivity } from "./call-activity";
import { changesOf, lineCount, lineCountText } from "./file-changes";
import { outputText } from "./output-text";

const EXIT_CODE = /^Exit code (\d+)/;

export function resultFact(call: CallActivity): string {
  if (call.state === "running" || call.tool === POLL_TOOL) return "";
  if (call.state === "stopped") return "stopped";
  if (call.state === "failed") return failureFact(call.output);
  const changed = lineCountText(lineCount(changesOf(call)));
  if (changed !== "") return changed;
  if (call.script !== null) return counted("call", call.script.calls.length);
  return factByTool(call);
}

export function workSpan(calls: CallActivity[]): { startedAt: number; ms: number } | null {
  const spans = calls
    .filter((call) => call.startedAt !== null && call.endedAt !== null)
    .map((call) => ({ from: call.startedAt!, to: call.endedAt! }))
    .sort((left, right) => left.from - right.from);
  const [first] = spans;
  if (first === undefined) return null;
  let reached = first.from;
  let ms = 0;
  for (const { from, to } of spans) {
    ms += Math.max(0, to - Math.max(from, reached));
    reached = Math.max(reached, to);
  }
  return { startedAt: first.from, ms };
}

function failureFact(output: unknown): string {
  const code = typeof output === "string" ? EXIT_CODE.exec(output)?.[1] : undefined;
  return code === undefined ? "failed" : `exit ${code}`;
}

function factByTool({ tool, output }: CallActivity): string {
  const fields = fieldsOf(output);
  if (tool === "Read") return counted("line", fieldsOf(fields.file).numLines);
  if (tool === "Grep" || tool === "Glob")
    return counted("match", fields.numMatches) || counted("file", fields.numFiles);
  if (tool === "Agent") return counted("call", fields.totalToolUseCount);
  if (tool === "WebFetch") return typeof fields.code === "number" ? `HTTP ${fields.code}` : "";
  if (kindOf(tool) !== "Bash") return "";
  if (typeof fields.backgroundTaskId === "string") return "in background";
  const text = outputText(output);
  return text === "" ? "no output" : counted("line", text.split("\n").length);
}

function counted(noun: string, count: unknown): string {
  if (typeof count !== "number") return "";
  return `${count} ${noun === "match" && count !== 1 ? "matches" : plural(noun, count)}`;
}
