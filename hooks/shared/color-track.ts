import { atom, read, update } from "claude-code";
import type { EngineInterface, On } from "claude-code";

import { transcriptSearch } from "./transcript-search";

const COLOR_ENTRY = '"type":"agent-color"';

const sessionColorAtom = atom({ plugin: "vane", key: "sessionColor" } as const, "default");
const transcriptPathAtom = atom({ plugin: "vane", key: "transcriptPath" } as const, "");

export function trackSessionColor(on: On): void {
  on(
    "classic.SessionStart",
    { source: ["startup", "resume", "clear", "compact", "fork"] },
    async ($, e, next) => {
      await refreshColor($, e.transcript_path);
      return next(e);
    },
  );

  on("command.run", { command: "color" }, async ($, e, next) => {
    const result = await next(e);
    await refreshColor($, await read($, transcriptPathAtom));
    return result;
  });

  on("classic.Stop", async ($, e, next) => {
    if (e.agent_id === undefined) await refreshColor($, e.transcript_path);
    return next(e);
  });
}

async function refreshColor($: EngineInterface, transcriptPath: string): Promise<void> {
  await update($, transcriptPathAtom, () => transcriptPath);
  const agentColor = await lastAgentColor($, transcriptPath);
  if (agentColor === undefined) return;
  await update($, sessionColorAtom, () => agentColor);
}

function colorOf(line: string): string | undefined {
  try {
    const { agentColor } = JSON.parse(line) as { agentColor?: unknown };
    return typeof agentColor === "string" ? agentColor : undefined;
  } catch {
    return undefined;
  }
}

async function lastAgentColor(
  $: EngineInterface,
  transcriptPath: string,
): Promise<string | undefined> {
  try {
    const { stdout } = await $.process.run(transcriptSearch(COLOR_ENTRY, transcriptPath));
    return stdout
      .trimEnd()
      .split("\n")
      .reverse()
      .map(colorOf)
      .find((color) => color !== undefined);
  } catch {
    return undefined;
  }
}
