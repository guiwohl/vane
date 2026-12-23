import { atom, memberOf, read, update } from "claude-code";
import type { EngineInterface, On, ToolCallInput, ToolCallResult } from "claude-code";

import type { ChatOutcome, ChatScript } from "../../../types";
import { SCRIPT_TOOL, fieldsOf, outcomeOf } from "./call-activity";
import { clippedText, keptResult } from "./kept-result";
import { bareOutcomesIn, rowText } from "./row-text";
import {
  INNER_CALL_PREFIX,
  isEmptyOutcome,
  outcomeIn,
  scriptAwaitingOutcome,
  scriptEndsIn,
  scriptOfEval,
  withInnerCall,
  withOutcomeKept,
  withReceipt,
  withScript,
  withScriptEnd,
} from "./script-ledger";
import type { ScriptEnd } from "./script-ledger";

const SCRIPT_CALLS = { tool: SCRIPT_TOOL as "Bash" };
const ENVELOPE_KEYS = new Set(["tool", "tool_use_id", "agentId", "requestMeta"]);

const chatCallAtom = atom({ plugin: "vane", key: "chatCall" } as const, null);
const chatInnerAtom = atom({ plugin: "vane", key: "chatInner" } as const, null);
const chatOutcomeAtom = atom({ plugin: "vane", key: "chatOutcome" } as const, null);
const chatScriptsAtom = atom({ plugin: "vane", key: "chatScripts" } as const, [] as ChatScript[]);

export function trackActivity(on: On): void {
  on("tool.call", async ($, e, next) => {
    if (e.agentId !== undefined || e.tool === SCRIPT_TOOL) return next(e);
    const id = e.tool_use_id;
    const isInner = id.startsWith(INNER_CALL_PREFIX);
    const startedAt = await $.clock.now();
    await update($, memberOf(chatCallAtom, { requestId: id }), () => ({
      startedAt,
      endedAt: null,
    }));
    if (isInner) await startInnerCall($, e, startedAt);
    try {
      const ran = await next(e);
      if (isInner) await keepInnerResult($, id, ran);
      return ran;
    } finally {
      const endedAt = await $.clock.now();
      await update($, memberOf(chatCallAtom, { requestId: id }), () => ({ startedAt, endedAt }));
    }
  });

  on("tool.call", SCRIPT_CALLS, async ($, e, next) => {
    if (e.agentId !== undefined) return next(e);
    const startedAt = await $.clock.now();
    await update($, chatScriptsAtom, (scripts) => withScript(scripts, e.tool_use_id, startedAt));
    const ran = await next(e);
    await recordScriptAnswer($, e.tool_use_id, startedAt, ran);
    return ran;
  });

  on(
    "session.append",
    { door: ["tool-result", "delivery", "attachment", "queue"] },
    async ($, e, next) => {
      const stored = await next(e);
      if (e.agentId !== undefined) return stored;
      const text = rowText(e.message.content);
      for (const end of scriptEndsIn(text)) await recordScriptEnd($, end);
      for (const bare of bareOutcomesIn(e.message.content))
        await recordNextOutcome($, outcomeIn(bare));
      return stored;
    },
  );
}

async function startInnerCall(
  $: EngineInterface,
  e: ToolCallInput,
  startedAt: number,
): Promise<void> {
  const input = Object.fromEntries(Object.entries(e).filter(([key]) => !ENVELOPE_KEYS.has(key)));
  await update($, memberOf(chatInnerAtom, { requestId: e.tool_use_id }), () => ({
    tool: e.tool,
    input: keptResult(input),
    output: null,
    isErrored: false,
  }));
  await update($, chatScriptsAtom, (scripts) => withInnerCall(scripts, e.tool_use_id, startedAt));
}

async function keepInnerResult($: EngineInterface, id: string, ran: ToolCallResult): Promise<void> {
  const isErrored = ran.deny !== undefined || ran.isError === true;
  const output = keptResult(isErrored ? (ran.deny ?? ran.text ?? ran.result) : ran.result);
  await update($, memberOf(chatInnerAtom, { requestId: id }), (inner) =>
    inner === null ? null : { ...inner, output, isErrored },
  );
}

async function recordScriptAnswer(
  $: EngineInterface,
  id: string,
  startedAt: number,
  ran: ToolCallResult,
): Promise<void> {
  const answer = fieldsOf(ran.result);
  if (answer.asyncDispatched === true && typeof answer.evalId === "number") {
    const { evalId } = answer;
    await update($, chatScriptsAtom, (scripts) => withReceipt(scripts, id, evalId));
    return;
  }
  const endedAt = await $.clock.now();
  const ranFor = typeof answer.ms === "number" ? answer.ms : endedAt - startedAt;
  await update($, chatScriptsAtom, (scripts) =>
    withScriptEnd(scripts, id, { startedAt: endedAt - ranFor, endedAt }),
  );
  const error = ran.deny ?? (ran.isError === true ? ran.text : undefined);
  const outcome = outcomeOf(error === undefined ? answer : { error });
  await keepOutcome($, id, outcome);
}

async function recordScriptEnd($: EngineInterface, end: ScriptEnd): Promise<void> {
  const { evalId, startedAt, endedAt, outcome } = end;
  const scripts = await update($, chatScriptsAtom, (current) => {
    const ended = scriptOfEval(current, evalId);
    return ended === null ? current : withScriptEnd(current, ended.id, { startedAt, endedAt });
  });
  const script = scriptOfEval(scripts, evalId);
  if (script === null || isEmptyOutcome(outcome)) return;
  await keepOutcome($, script.id, outcome);
}

async function recordNextOutcome($: EngineInterface, outcome: ChatOutcome): Promise<void> {
  const script = scriptAwaitingOutcome(await read($, chatScriptsAtom));
  if (script !== null) await keepOutcome($, script.id, outcome);
}

async function keepOutcome($: EngineInterface, id: string, outcome: ChatOutcome): Promise<void> {
  await update($, chatScriptsAtom, (scripts) => withOutcomeKept(scripts, id));
  await update($, memberOf(chatOutcomeAtom, { requestId: id }), () => ({
    log: clippedText(outcome.log),
    result: clippedText(outcome.result),
    error: clippedText(outcome.error),
  }));
}
