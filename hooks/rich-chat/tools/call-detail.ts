import { displayWidth } from "../../shared/text-width";
import { kindOf } from "../../shared/tools";
import { fieldsOf } from "./call-activity";
import type { CallActivity } from "./call-activity";
import { changesOf } from "./file-changes";
import type { FileChange } from "./file-changes";
import { outputText } from "./output-text";
import { printable } from "./printable";

export type SourceLook = { path?: string; language?: string; startLine?: number };

export type DetailBlock =
  | { kind: "text"; key: string; text: string; look: SourceLook | null }
  | { kind: "diff"; key: string; change: FileChange; isNamed: boolean }
  | { kind: "note"; key: string; text: string };

const SHOWN_BY_ROW = new Set([
  "file_path",
  "notebook_path",
  "pattern",
  "url",
  "query",
  "description",
  "skill",
  "command",
  "code",
  "content",
  "old_string",
  "new_string",
  "timeout",
]);

export function callDetail(call: CallActivity, targetCells: number): DetailBlock[] {
  const blocks = [...inputBlocks(call, targetCells), ...outputBlocks(call)];
  if (blocks.length > 0) return blocks;
  return [note(call.state === "running" ? "No output yet" : "No output")];
}

function inputBlocks({ id, tool, input }: CallActivity, targetCells: number): DetailBlock[] {
  const key = `input:${id}`;
  if (typeof input.command === "string") {
    const command = printable(input.command).trim();
    const isWholeInRow = !command.includes("\n") && displayWidth(command) <= targetCells;
    return isWholeInRow ? [] : [{ kind: "text", key, text: command, look: { language: "bash" } }];
  }
  if (tool === "MultiEdit") return [];
  const lines = Object.entries(input)
    .filter(([name]) => !SHOWN_BY_ROW.has(name))
    .map(
      ([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`,
    );
  if (lines.length === 0) return [];
  return [{ kind: "text", key, text: printable(lines.join("\n")), look: null }];
}

function outputBlocks(call: CallActivity): DetailBlock[] {
  if (call.script !== null) return scriptBlocks(call);
  const changes = call.state === "failed" ? [] : changesOf(call);
  const isCommand = kindOf(call.tool) === "Bash";
  const diffs = changes.map((change, index): DetailBlock => ({
    kind: "diff",
    key: `diff:${call.id}:${index}`,
    change,
    isNamed: isCommand,
  }));
  if (diffs.length > 0 && !isCommand) return diffs;
  return [...plainOutput(call), ...diffs];
}

function plainOutput(call: CallActivity): DetailBlock[] {
  const key = `output:${call.id}`;
  const file = fieldsOf(fieldsOf(call.output).file);
  if (call.tool === "Read" && call.state === "done") {
    if (typeof file.content !== "string") return [note("This file is not text")];
    const look = {
      path: String(file.filePath),
      startLine: typeof file.startLine === "number" ? file.startLine : 1,
    };
    const text = printable(file.content).replace(/\n$/, "");
    return text === "" ? [note("The file is empty")] : [{ kind: "text", key, text, look }];
  }
  const text = outputText(call.output);
  return text === "" ? [] : [{ kind: "text", key, text, look: null }];
}

function scriptBlocks({ id, state, script }: CallActivity): DetailBlock[] {
  const outcome = script?.outcome ?? null;
  if (outcome === null)
    return state === "running" ? [] : [note("Its result did not reach this conversation")];
  const text = [outcome.error, outcome.log, outcome.result]
    .map((part) => printable(part).trim())
    .filter((part) => part !== "")
    .join("\n");
  return text === "" ? [] : [{ kind: "text", key: `output:${id}`, text, look: null }];
}

function note(text: string): DetailBlock {
  return { kind: "note", key: "note", text };
}
