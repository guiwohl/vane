import { atom, read, update } from "claude-code";
import type { EngineInterface, On } from "claude-code";

import { ANY_VALUE } from "./matchers";
import { countsIn, withUse } from "./use-counts";
import type { UseCounts } from "./use-counts";
import { transcriptCalls } from "./transcript-calls";
import type { TranscriptCall } from "./transcript-calls";

export const TOOL_USES_KEY = "toolUses";

const MCP_PREFIX = "mcp__";
const KEPT_COUNTED = 4096;

const launchFolderAtom = atom({ plugin: "vane-code-mode", key: "launchFolder" } as const, "");
const toolUsesAtom = atom(
  { plugin: "vane-code-mode", key: "toolUses" } as const,
  {} as Record<string, number>,
);
const mcpCountedAtom = atom(
  { plugin: "vane-code-mode", key: "mcpCountedIds" } as const,
  { ids: [], fresh: [] } as CountedIds,
);

type CountedIds = { ids: string[]; fresh: string[] };

export function trackMcpUses(on: On): void {
  on("session.start", { isInteractive: true }, async ($, e, next) => {
    const known = await read($, launchFolderAtom);
    const counts = countsIn(await storedUses($), known === "" ? e.cwd : known);
    await update($, toolUsesAtom, () => counts);
    await newlyCounted($, await mcpCallsOf($, undefined));
    return next(e);
  });

  on("turn.step", { model: ANY_VALUE }, async function* ($, e, next) {
    const step = yield* next(e);
    await countNewUses($, e.agentId);
    return step;
  });

  on("turn.complete", { turnId: ANY_VALUE }, async ($, e, next) => {
    await countNewUses($, e.agentId);
    return next(e);
  });
}

async function countNewUses($: EngineInterface, agentId: string | undefined): Promise<void> {
  const folder = await read($, launchFolderAtom);
  if (folder === "") return;
  const fresh = await newlyCounted($, await mcpCallsOf($, agentId));
  if (fresh.length === 0) return;
  const all = fresh.reduce((uses, call) => withUse(uses, folder, call.tool), await storedUses($));
  await $.store.set(TOOL_USES_KEY, all);
  await update($, toolUsesAtom, () => countsIn(all, folder));
}

async function mcpCallsOf(
  $: EngineInterface,
  agentId: string | undefined,
): Promise<TranscriptCall[]> {
  const transcript =
    agentId === undefined ? await $.session.messages() : await $.session.messages({ agentId });
  return transcriptCalls(transcript).filter((call) => call.tool.startsWith(MCP_PREFIX));
}

async function newlyCounted(
  $: EngineInterface,
  calls: TranscriptCall[],
): Promise<TranscriptCall[]> {
  const { fresh } = await update($, mcpCountedAtom, ({ ids }) => {
    const known = new Set(ids);
    const added = calls.map((call) => call.id).filter((id) => !known.has(id));
    return { ids: [...ids, ...added].slice(-KEPT_COUNTED), fresh: added };
  });
  const added = new Set(fresh);
  return calls.filter((call) => added.has(call.id));
}

async function storedUses($: EngineInterface): Promise<UseCounts> {
  return ((await $.store.get(TOOL_USES_KEY)) ?? {}) as UseCounts;
}
