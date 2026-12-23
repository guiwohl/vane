import { clipEnd } from "../../shared/text-width";
import type { CallActivity } from "./call-activity";
import { resultFact } from "./call-facts";
import { agentLine, scriptDescription, targetText, wordsOf } from "./call-words";
import type { Places } from "./call-words";
import { changesOf, lineCount, lineCountText } from "./file-changes";

const LISTED_TARGET_CELLS = 40;

export type ActivityState = "running" | "failed" | "settled";

export type ActivitySummary = { lead: string; rest: string } & (
  { state: Exclude<ActivityState, "failed"> } | { state: "failed"; culprit: CallActivity }
);

export function activitySummary(calls: CallActivity[], places: Places): ActivitySummary {
  const running = calls.filter((call) => call.state === "running");
  if (running.length > 0) return runningSummary(running, places);
  const steps = calls.flatMap(stepsOf);
  const title = calls.length === 1 ? scriptTitleOf(calls[0]!) : "";
  const failed = steps.find((step) => step.state === "failed");
  if (failed !== undefined) return failedSummary(failed, { steps, title }, places);
  const [only] = steps;
  if (title === "" && steps.length === 1 && only !== undefined) return singleSummary(only, places);
  const parts = partsOf(steps, places);
  if (title === "") return { state: "settled", lead: sentence(parts), rest: "" };
  const isBare = steps.length === 1 && only?.script != null;
  return { state: "settled", lead: title, rest: isBare ? "" : ` · ${parts.join(", ")}` };
}

function stepsOf(call: CallActivity): CallActivity[] {
  const inner = call.script?.calls ?? [];
  if (inner.length === 0) return [call];
  const isFailureExplained = inner.some((step) => step.state === "failed");
  return call.state === "failed" && !isFailureExplained ? [call, ...inner] : inner;
}

function scriptTitleOf(call: CallActivity): string {
  return call.script === null ? "" : scriptDescription(call.input);
}

function runningSummary(running: CallActivity[], places: Places): ActivitySummary {
  const call = running[0]!;
  const others = running.length > 1 ? ` and ${running.length - 1} more` : "";
  const innerNow = call.script?.calls.findLast((inner) => inner.state === "running");
  if (innerNow === undefined)
    return { state: "running", lead: `${doing(call, places)}${others}`, rest: "" };
  const title = scriptTitleOf(call);
  const now = doing(innerNow, places);
  return title === ""
    ? { state: "running", lead: `${now}${others}`, rest: "" }
    : { state: "running", lead: `${title}${others}`, rest: ` · ${withinTitle(innerNow, now)}` };
}

function failedSummary(
  failed: CallActivity,
  { steps, title }: { steps: CallActivity[]; title: string },
  places: Places,
): ActivitySummary {
  const fact = resultFact(failed);
  const others = partsOf(
    steps.filter((step) => step !== failed),
    places,
  );
  const reason = fact === "failed" || fact === "" ? [] : [fact];
  const context = title === "" || failed.script !== null ? [] : [title];
  const rest = [...reason, ...context, ...others].join(", ");
  return {
    state: "failed",
    culprit: failed,
    lead: `${clipEnd(targetText(failed, places), LISTED_TARGET_CELLS)} failed`,
    rest: rest === "" ? "" : ` · ${rest}`,
  };
}

function singleSummary(call: CallActivity, places: Places): ActivitySummary {
  if (call.script !== null) return { state: "settled", lead: targetText(call, places), rest: "" };
  const fact = resultFact(call);
  const separator = changesOf(call).length > 0 ? " " : " · ";
  return {
    state: "settled",
    lead: `${wordsOf(call.tool).done} ${targetText(call, places)}`,
    rest: fact === "" ? "" : `${separator}${fact}`,
  };
}

function partsOf(calls: CallActivity[], places: Places): string[] {
  const verbs = new Set(calls.map((call) => wordsOf(call.tool)));
  return Array.from(verbs, (words) => {
    const group = calls.filter((call) => wordsOf(call.tool) === words);
    const targets = new Set(group.map((call) => targetText(call, places)));
    const count = words.noun === "file" ? targets.size : group.length;
    const [target = ""] = targets;
    const what = count === 1 ? clipEnd(target, LISTED_TARGET_CELLS) : `${count} ${words.plural}`;
    const changed = lineCountText(lineCount(group.flatMap(changesOf)));
    return [lowerFirst(words.done), what, changed].filter((part) => part !== "").join(" ");
  });
}

function withinTitle(call: CallActivity, now: string): string {
  return call.flying === null ? lowerFirst(now) : now;
}

function doing(call: CallActivity, places: Places): string {
  if (call.flying !== null) return agentLine(call.flying);
  const target = targetText(call, places);
  return call.script === null ? `${wordsOf(call.tool).running} ${target}` : target;
}

function sentence(parts: string[]): string {
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
