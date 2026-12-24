import type { ChatAgent } from "../../../types";
import { clipEnd, displayWidth } from "../../shared/text-width";
import { isPathTool } from "../../shared/tools";

const MCP_PREFIX = "mcp__";
const MCP_SEPARATOR = "__";
const PATH_CUT = "…";
const PATH_SEPARATOR = /[\\/]/;
const SPAWN_TOOLS = new Set(["Agent", "Task"]);

export function stepOf({ calls }: ChatAgent, cells: number): string {
  const work = calls.filter(({ tool }) => !SPAWN_TOOLS.has(tool));
  const latest = work.at(-1);
  if (latest) {
    const others = work.length > 1 ? ` +${work.length - 1}` : "";
    return `${callText(latest.tool, latest.target, cells - others.length)}${others}`;
  }
  if (calls.length === 0) return "Thinking";
  return calls.length === 1 ? "Waiting for its agent" : `Waiting for ${calls.length} agents`;
}

function callText(tool: string, target: string, cells: number): string {
  const label = toolLabel(tool);
  if (target === "") return clipEnd(label, cells);
  const room = cells - displayWidth(label) - 1;
  const fitted = isPathTool(tool) ? clipPath(target, room) : target;
  return clipEnd(`${label} ${fitted}`, cells);
}

function toolLabel(tool: string): string {
  if (!tool.startsWith(MCP_PREFIX)) return tool;
  return tool.slice(MCP_PREFIX.length).split(MCP_SEPARATOR).join(" ");
}

function clipPath(path: string, cells: number): string {
  if (displayWidth(path) <= cells) return path;
  const segments = path.split(PATH_SEPARATOR).filter((segment) => segment !== "");
  const separator = path.includes("\\") ? "\\" : "/";
  const cut = `${PATH_CUT}${separator}`;
  let kept = segments.at(-1) ?? "";
  for (const segment of segments.slice(0, -1).reverse()) {
    const longer = `${segment}${separator}${kept}`;
    if (displayWidth(longer) + cut.length > cells) break;
    kept = longer;
  }
  return `${cut}${kept}`;
}
