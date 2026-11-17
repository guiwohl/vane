import { gitText } from "./git-run";
import { atom, read, update } from "claude-code";
import type { EngineInterface, On, Timer } from "claude-code";

import type { AgentTree } from "../types";
import { AGENTS_TAB } from "./agents-tab";
import {
  completed,
  isRunning,
  located,
  pruned,
  reconciled,
  spawned,
  stepped,
  withRunningCalls,
} from "./agents-model";
import type { Place } from "./agents-place";
import { firstDirectory, isBackgroundSpawn, runningCallsOf } from "./agents-calls";
import { transcriptCalls } from "./transcript-calls";
import { PANE } from "./pane-tab";
import {
  afterAgentRequest,
  BACKGROUND_OWNER,
  emptySpend,
  hasBaseline,
  SPEND_SESSIONS_KEY,
  withBaseline,
  withSession,
} from "./spend-model";
import { forgetShownTab, isShownTab, justEntered } from "./shown-tab";
import { folderName, isInside } from "./paths";

const FLUSH_DELAY_MS = 300;
const POLL_MS = 1000;
const PRESENT_AGENT_ID = /^(?!undefined$)./;

const agentsAtom = atom({ plugin: "vane-code-mode", key: "agents" } as const, {} as AgentTree);
const sessionUsdAtom = atom(
  { plugin: "vane-code-mode", key: "sessionUsd" } as const,
  null as number | null,
);

const openAgentAtom = atom(
  { plugin: "vane-code-mode", key: "openAgent" } as const,
  null as string | null,
);

const spendAtom = atom({ plugin: "vane-code-mode", key: "spend" } as const, emptySpend());

let tree: AgentTree = {};
let seeding: Promise<void> | undefined;
let pendingFlush: Timer | undefined;
let poller: Timer | undefined;
let lastUsd: number | null | undefined;
const places = new Map<string, Place | null>();
const rootOfAgent = new Map<string, string>();

export function trackAgents(on: On): void {
  on("turn.step", { agentId: PRESENT_AGENT_ID }, async function* ($, e, next) {
    const agentId = e.agentId;
    if (agentId === undefined) return yield* next(e);
    const startedAt = await $.clock.now();
    await introduce($, agentId, e.model, startedAt);
    const step = yield* next(e);
    await record($, (current) =>
      stepped(current, agentId, {
        model: e.model,
        effort: e.effort?.toString(),
        usage: step.usage,
      }),
    );
    if (step.usage !== null) {
      const request = {
        agentId,
        index: e.index,
        usage: step.usage,
        startedAt,
        endedAt: await $.clock.now(),
      };
      const owner = tree[agentId]?.type ?? BACKGROUND_OWNER;
      const state = await update($, spendAtom, (current) =>
        afterAgentRequest(current, owner, request),
      );
      await $.store.set(
        SPEND_SESSIONS_KEY,
        withSession(await $.store.get(SPEND_SESSIONS_KEY), await $.session.id(), state),
      );
    }
    await followCalls($, agentId);
    return step;
  });

  on("turn.complete", { agentId: PRESENT_AGENT_ID }, async ($, e, next) => {
    const agentId = e.agentId;
    if (agentId === undefined) return next(e);
    const at = await $.clock.now();
    await record($, (current) => completed(current, agentId, e.reason, at));
    await relocate($, agentId);
    if ((await read($, openAgentAtom)) === agentId) await update($, openAgentAtom, () => null);
    return next(e);
  });

  on("ui.render", { component: "Pane", requestId: PANE }, ($, e, next) => {
    if (justEntered(AGENTS_TAB.id)) void watchAgents($);
    return next(e);
  });

  on("ui.close", { id: PANE }, async ($, e, next) => {
    forgetShownTab();
    stopPolling();
    return next(e);
  });

  on("session.measure", { changed: ["cost"] }, async ($, e, next) => {
    const usd = e.cost?.usd ?? null;
    if (usd !== lastUsd) {
      lastUsd = usd;
      await update($, sessionUsdAtom, () => usd);
      if (usd !== null) await settleBaseline($, usd);
    }
    return next(e);
  });

  on("classic.SessionStart", { source: "clear" }, async ($, e, next) => {
    stopPolling();
    places.clear();
    rootOfAgent.clear();
    await record($, () => ({}));
    await update($, openAgentAtom, () => null);
    return next(e);
  });
}

async function introduce(
  $: EngineInterface,
  agentId: string,
  fallbackModel: string,
  at: number,
): Promise<void> {
  await seeded($);
  if (tree[agentId]) return;
  const info = (await $.agent.list()).find((listed) => listed.id === agentId);
  if (!info) return;
  const parentCalls = transcriptCalls(
    await $.session.messages(info.parentId === undefined ? {} : { agentId: info.parentId }),
  );
  await record($, (current) =>
    spawned(current, {
      id: agentId,
      parentId: info.parentId,
      type: info.type,
      description: info.description,
      name: info.name,
      background: isBackgroundSpawn(parentCalls, agentId),
      model: info.model ?? fallbackModel,
      at,
    }),
  );
  if (isShownTab(AGENTS_TAB.id)) startPolling($);
  if (info.cwd !== (await $.session.cwd())) await locate($, agentId, info.cwd);
}

async function followCalls($: EngineInterface, agentId: string): Promise<void> {
  const calls = transcriptCalls(await $.session.messages({ agentId }));
  await record($, (current) => withRunningCalls(current, agentId, runningCallsOf(calls)));
  const directory = firstDirectory(calls);
  if (directory !== undefined && !rootOfAgent.has(agentId)) await locate($, agentId, directory);
}

async function locate($: EngineInterface, agentId: string, dir: string): Promise<void> {
  if (!places.has(dir)) places.set(dir, await readPlace($, dir));
  const place = places.get(dir);
  if (!place) return;
  rootOfAgent.set(agentId, place.root);
  await showPlace($, agentId, place);
}

async function relocate($: EngineInterface, agentId: string): Promise<void> {
  const root = rootOfAgent.get(agentId);
  if (root === undefined) return;
  const place = await readPlace($, root);
  if (!place) return;
  places.set(root, place);
  await showPlace($, agentId, place);
}

async function showPlace(
  $: EngineInterface,
  agentId: string,
  { root, branch }: Place,
): Promise<void> {
  const isMainCheckout = isInside(await $.session.cwd(), root);
  await record($, (current) =>
    located(current, agentId, { branch, ...(!isMainCheckout && { worktree: folderName(root) }) }),
  );
}

async function readPlace($: EngineInterface, dir: string): Promise<Place | null> {
  const out = await gitText(
    {
      run: (argv) => $.process.run(argv),
      report: (error) => $.ui.log(`git failed: ${String(error)}`, { to: "debug" }),
    },
    dir,
    ["rev-parse", "--show-toplevel", "--abbrev-ref", "HEAD"],
  );
  const [root, branch] = out?.split("\n") ?? [];
  return root && branch ? { root, branch } : null;
}

async function record(
  $: EngineInterface,
  change: (current: AgentTree) => AgentTree,
): Promise<void> {
  await seeded($);
  const changed = change(tree);
  if (changed === tree) return;
  tree = changed;
  scheduleFlush($);
}

function seeded($: EngineInterface): Promise<void> {
  seeding ??= read($, agentsAtom).then((saved) => {
    tree = saved;
  });
  return seeding;
}

async function watchAgents($: EngineInterface): Promise<void> {
  await pollOnce($);
  startPolling($);
}

function startPolling($: EngineInterface): void {
  if (hasRunningAgent()) poller ??= $.clock.every(POLL_MS, () => void pollOnce($));
}

function stopPolling(): void {
  poller?.cancel();
  poller = undefined;
}

function hasRunningAgent(): boolean {
  return Object.values(tree).some(isRunning);
}

async function pollOnce($: EngineInterface): Promise<void> {
  const [listed, at] = await Promise.all([$.agent.list(), $.clock.now()]);
  await record($, (current) => reconciled(current, listed, at));
  await closeStoppedAgent($);
  $.ui.invalidate("ui.render");
  if (!hasRunningAgent() || !isShownTab(AGENTS_TAB.id)) stopPolling();
}

async function closeStoppedAgent($: EngineInterface): Promise<void> {
  const openId = await read($, openAgentAtom);
  if (openId === null) return;
  const node = tree[openId];
  if (!node || !isRunning(node)) await update($, openAgentAtom, () => null);
}

function scheduleFlush($: EngineInterface): void {
  if (pendingFlush) return;
  pendingFlush = $.clock.after(FLUSH_DELAY_MS, () => {
    pendingFlush = undefined;
    tree = pruned(tree);
    void update($, agentsAtom, () => tree);
  });
}

async function settleBaseline($: EngineInterface, usd: number): Promise<void> {
  if (hasBaseline(await read($, spendAtom))) return;
  const state = await update($, spendAtom, (current) => withBaseline(current, usd));
  await $.store.set(
    SPEND_SESSIONS_KEY,
    withSession(await $.store.get(SPEND_SESSIONS_KEY), await $.session.id(), state),
  );
}
