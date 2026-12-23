import type { ChatOutcome, ChatScript } from "../../../types";

export const INNER_CALL_PREFIX = "repl_";

const DETACH_MS = 30_000;
const KEPT_SCRIPTS = 400;
const EVENT = /<event\b([^>]*)>([\s\S]*?)<\/event>/g;

export type ScriptEnd = {
  evalId: number;
  startedAt: number;
  endedAt: number;
  outcome: ChatOutcome;
};

type Span = { startedAt: number; endedAt: number };

export function withScript(scripts: ChatScript[], id: string, startedAt: number): ChatScript[] {
  const script = {
    id,
    evalId: null,
    startedAt,
    endedAt: null,
    isUnseen: false,
    hasOutcome: false,
    calls: [],
  };
  return [...scripts, script].slice(-KEPT_SCRIPTS);
}

export function withReceipt(scripts: ChatScript[], id: string, evalId: number): ChatScript[] {
  return scripts.map((script) => (script.id === id ? { ...script, evalId } : script));
}

export function withInnerCall(scripts: ChatScript[], id: string, startedAt: number): ChatScript[] {
  const owner = scriptStartedBy(scripts, startedAt);
  if (owner === null) return scripts;
  return scripts.map((script) =>
    script.id === owner.id ? { ...script, calls: [...script.calls, { id, startedAt }] } : script,
  );
}

export function withScriptEnd(scripts: ChatScript[], id: string, span: Span): ChatScript[] {
  return reattributed(
    scripts.map((script) => (script.id === id ? { ...script, ...span, isUnseen: false } : script)),
  );
}

export function withPendingUnseen(scripts: ChatScript[]): ChatScript[] {
  return scripts.map((script) =>
    script.endedAt === null ? { ...script, isUnseen: true } : script,
  );
}

export function scriptOfEval(scripts: ChatScript[], evalId: number): ChatScript | null {
  return scripts.findLast((script) => script.evalId === evalId) ?? null;
}

export function scriptAwaitingOutcome(scripts: ChatScript[]): ChatScript | null {
  return scripts.find((script) => script.evalId !== null && !script.hasOutcome) ?? null;
}

export function withOutcomeKept(scripts: ChatScript[], id: string): ChatScript[] {
  return scripts.map((script) => (script.id === id ? { ...script, hasOutcome: true } : script));
}

export function outcomeIn(body: string): ChatOutcome {
  return { log: part(body, "log"), result: part(body, "result"), error: part(body, "error") };
}

export function isEmptyOutcome({ log, result, error }: ChatOutcome): boolean {
  return log === "" && result === "" && error === "";
}

export function isShownInScript(scripts: ChatScript[], callId: string): boolean {
  return scripts.some((script) => script.calls.some((call) => call.id === callId));
}

export function scriptEndsIn(content: string): ScriptEnd[] {
  return Array.from(content.matchAll(EVENT), ([, head = "", body = ""]) =>
    scriptEnd(head, body),
  ).filter((end) => end !== null);
}

function scriptStartedBy(scripts: ChatScript[], now: number): ChatScript | null {
  const pending = scripts.filter((script) => script.endedAt === null && !script.isUnseen);
  const running = pending.find((script) => now - script.startedAt < DETACH_MS);
  return running ?? pending.at(-1) ?? scripts.at(-1) ?? null;
}

function reattributed(scripts: ChatScript[]): ChatScript[] {
  const placed = scripts.flatMap((script) =>
    script.calls.map((call) => {
      const owners = scripts.filter((candidate) => covers(candidate, call.startedAt));
      return { call, owner: owners.length === 1 ? owners[0]!.id : script.id };
    }),
  );
  return scripts.map((script) => ({
    ...script,
    calls: placed.filter(({ owner }) => owner === script.id).map(({ call }) => call),
  }));
}

function covers(script: ChatScript, moment: number): boolean {
  return script.endedAt !== null && script.startedAt <= moment && moment <= script.endedAt;
}

function scriptEnd(head: string, body: string): ScriptEnd | null {
  const evalId = Number(attribute(head, "eval"));
  const endedAt = Date.parse(attribute(head, "at"));
  if (attribute(head, "kind") !== "repl-eval" || !Number.isFinite(evalId)) return null;
  if (!Number.isFinite(endedAt)) return null;
  return {
    evalId,
    startedAt: endedAt - Number(attribute(head, "ms")),
    endedAt,
    outcome: outcomeIn(body),
  };
}

function attribute(head: string, name: string): string {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(head)?.[1] ?? "";
}

function part(body: string, tag: string): string {
  const pattern = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  return Array.from(body.matchAll(pattern), ([, text = ""]) => unescaped(text)).join("\n");
}

function unescaped(text: string): string {
  return text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}
