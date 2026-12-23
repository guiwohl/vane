import { fieldsOf } from "./call-activity";
import type { CallActivity } from "./call-activity";

export type Hunk = { oldStart: number; newStart: number; lines: string[] };

export type FileChange = { filePath: string; hunks: Hunk[] };

export type LineCount = { added: number; removed: number };

export function changesOf(call: CallActivity): FileChange[] {
  if (call.script !== null) return call.script.calls.flatMap(changesOf);
  const output = fieldsOf(call.output);
  if (typeof output.filePath === "string" && Array.isArray(output.structuredPatch))
    return [{ filePath: output.filePath, hunks: hunksOf(output) }];
  const { files } = fieldsOf(output.bashEditDiff);
  return Array.isArray(files) ? (files as FileChange[]) : [];
}

export function lineCount(changes: FileChange[]): LineCount {
  const lines = changes.flatMap(({ hunks }) => hunks.flatMap((hunk) => hunk.lines));
  return {
    added: lines.filter((line) => line.startsWith("+")).length,
    removed: lines.filter((line) => line.startsWith("-")).length,
  };
}

export function lineCountText({ added, removed }: LineCount): string {
  const parts = [added > 0 ? `+${added}` : "", removed > 0 ? `−${removed}` : ""];
  return parts.filter((part) => part !== "").join(" ");
}

function hunksOf(output: Record<string, unknown>): Hunk[] {
  const patch = output.structuredPatch as Hunk[];
  const { content } = output;
  if (patch.length > 0 || output.type !== "create" || typeof content !== "string") return patch;
  if (content === "") return [];
  const lines = content.replace(/\n$/, "").split("\n");
  return [{ oldStart: 0, newStart: 1, lines: lines.map((line) => `+${line}`) }];
}
