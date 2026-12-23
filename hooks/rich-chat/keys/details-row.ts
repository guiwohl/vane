import { POLL_TOOL } from "../tools/call-activity";
import { INNER_CALL_PREFIX } from "../tools/script-ledger";

type MadeCall = { tool: string; tool_use_id: string; agentId?: string };

const LINE_KEY = "activity";
const TOOLS_WITHOUT_DETAILS = new Set<string>([POLL_TOOL, "AskUserQuestion", "ExitPlanMode"]);

export function hasDetails({ tool, tool_use_id: id, agentId }: MadeCall): boolean {
  if (agentId !== undefined || id.startsWith(INNER_CALL_PREFIX)) return false;
  return !TOOLS_WITHOUT_DETAILS.has(tool);
}

export function isOpen(keys: readonly string[]): boolean {
  return keys.includes(LINE_KEY);
}

export function toggled(keys: readonly string[]): string[] {
  return isOpen(keys) ? keys.filter((key) => key !== LINE_KEY) : [...keys, LINE_KEY];
}
