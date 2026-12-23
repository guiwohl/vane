import type { EngineInterface, On } from "claude-code";

import { refusalFor } from "./subagent-brief";
import type { CallStyle } from "./subagent-brief";

const GATE_FAILED =
  "Subagent not started: vane's brief check failed before it could read the call. Tell the user that hooks/guard/subagent-gate.ts needs fixing. Do not retry in a loop.";

export function requireSubagentBrief(on: On): void {
  on("classic.PreToolUse", { tool: "Agent" }, async ($, e, next) => {
    const refusal = refusalFor(
      {
        name: e.name,
        description: e.description,
        prompt: e.prompt,
        subagentType: e.subagent_type,
      },
      await callStyle($),
    );
    return refusal === undefined ? next(e) : { deny: refusal };
  }).catch((_$, e, next) => (next.called ? next(e) : { deny: GATE_FAILED }));
}

async function callStyle($: EngineInterface): Promise<CallStyle> {
  const flag = await $.env.get("CLAUDE_CODE_EXPERIMENTAL_CODE_MODE");
  return flag === "1" || flag === "true" ? "script" : "tool";
}
