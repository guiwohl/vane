import { singleLine } from "../../shared/format";
import { isPathTool, targetOf } from "../../shared/tools";
import { isInside, relativePath } from "../../shared/paths";
import { SCRIPT_TOOL } from "./call-activity";
import type { CallActivity, FlyingAgent } from "./call-activity";

type Words = { done: string; running: string; noun: string; plural: string };

export type Places = { cwd: string; home: string };

const UNTITLED_SCRIPT = "Script";
const MCP_TOOL = /^mcp__(.+?)__(.+)$/;

const READ: Words = { done: "Read", running: "Reading", noun: "file", plural: "files" };
const RUN: Words = { done: "Ran", running: "Running", noun: "command", plural: "commands" };
const EDIT: Words = { done: "Edited", running: "Editing", noun: "file", plural: "files" };
const WRITE: Words = { done: "Wrote", running: "Writing", noun: "file", plural: "files" };
const SEARCH: Words = { done: "Searched", running: "Searching", noun: "time", plural: "times" };
const FETCH: Words = { done: "Fetched", running: "Fetching", noun: "page", plural: "pages" };
const ASK: Words = { done: "Asked", running: "Asking", noun: "agent", plural: "agents" };
const SCRIPT: Words = { done: "Script", running: "Script", noun: "script", plural: "scripts" };
const USE: Words = { done: "Used", running: "Using", noun: "tool", plural: "tools" };

const WORDS_BY_TOOL = new Map<string, Words>([
  ["Read", READ],
  ["Bash", RUN],
  ["PowerShell", RUN],
  ["Edit", EDIT],
  ["MultiEdit", EDIT],
  ["NotebookEdit", EDIT],
  ["Write", WRITE],
  ["Grep", SEARCH],
  ["Glob", SEARCH],
  ["WebSearch", SEARCH],
  ["WebFetch", FETCH],
  ["Agent", ASK],
  ["Task", ASK],
  [SCRIPT_TOOL, SCRIPT],
]);

export function wordsOf(tool: string): Words {
  return WORDS_BY_TOOL.get(tool) ?? USE;
}

export function targetText(call: CallActivity, places: Places): string {
  const { tool, input } = call;
  if (tool === SCRIPT_TOOL) return scriptTitle(input);
  if (tool === "Skill") return `${String(input.skill)} skill`;
  if (isPathTool(tool)) return shortPath(targetOf(input), places);
  if (WORDS_BY_TOOL.has(tool)) return targetOf(input);
  const [, server = "", name = tool] = MCP_TOOL.exec(tool) ?? [];
  return [server, name, targetOf(input)].filter((part) => part !== "").join(" ");
}

export function agentLine({ name, step }: FlyingAgent): string {
  return `${name} · ${step}`;
}

export function shortPath(path: string, { cwd, home }: Places): string {
  const inProject = relativePath(path, cwd);
  if (inProject !== path || home === "" || path === home || !isInside(path, home)) return inProject;
  return `~${path.slice(home.length)}`;
}

export function scriptDescription(input: Record<string, unknown>): string {
  return typeof input.description === "string" ? singleLine(input.description) : "";
}

function scriptTitle(input: Record<string, unknown>): string {
  return scriptDescription(input) || UNTITLED_SCRIPT;
}
