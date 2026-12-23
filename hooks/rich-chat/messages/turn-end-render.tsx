import { atom, read, update } from "claude-code";
import type { EngineInterface, On } from "claude-code";

import type { ChatTurnEnd } from "../../../types";
import { transcriptSearch } from "../../shared/transcript-search";
import { TURN_END_ENTRY, hasEnd, sameEnds, turnEndLine, turnEndText, turnEndsIn } from "./turn-end";

type TurnEndSearch = {
  isRunning: boolean;
  askedLines: Set<string>;
  readsLeft: Map<number, number>;
};

const READS_PER_LINE = 4;
const WAIT_BETWEEN_READS_MS = 500;
const AFTER_DRAWING_MS = 0;
const NO_MATCH = 1;

const transcriptPathAtom = atom({ plugin: "vane", key: "transcriptPath" } as const, "");
const chatTurnEndsAtom = atom(
  { plugin: "vane", key: "chatTurnEnds" } as const,
  [] as ChatTurnEnd[],
);

export function renderTurnEnds(on: On): void {
  const search: TurnEndSearch = { isRunning: false, askedLines: new Set(), readsLeft: new Map() };

  on("ui.render", { component: "TurnDuration" }, async ($, e, next) => {
    const { isExpanded, waitingFor, durationMs } = e.props;
    if (isExpanded === true || waitingFor !== undefined) return next(e);
    const ends = await read($, chatTurnEndsAtom);
    if (!hasEnd(ends, durationMs) && !search.askedLines.has(e.requestId)) {
      search.askedLines.add(e.requestId);
      search.readsLeft.set(durationMs, READS_PER_LINE);
      if (!search.isRunning) {
        search.isRunning = true;
        $.clock.after(AFTER_DRAWING_MS, () => void findTurnEnds($, search));
      }
    }
    return turnEndLine($.ui.resolve(e), turnEndText(ends, durationMs));
  });
}

async function findTurnEnds($: EngineInterface, search: TurnEndSearch): Promise<void> {
  try {
    let kept = await read($, chatTurnEndsAtom);
    while (search.readsLeft.size > 0) {
      const recorded = await recordedEnds($, kept);
      if (!sameEnds(recorded, kept)) await update($, chatTurnEndsAtom, () => recorded);
      kept = recorded;
      search.readsLeft = stillMissing(search.readsLeft, recorded);
      if (search.readsLeft.size > 0) await $.clock.sleep(WAIT_BETWEEN_READS_MS);
    }
  } finally {
    search.isRunning = false;
  }
}

async function recordedEnds($: EngineInterface, kept: ChatTurnEnd[]): Promise<ChatTurnEnd[]> {
  const path = await read($, transcriptPathAtom);
  try {
    const { stdout, exitCode } = await $.process.run(transcriptSearch(TURN_END_ENTRY, path));
    return exitCode > NO_MATCH ? kept : turnEndsIn(stdout);
  } catch {
    return kept;
  }
}

function stillMissing(readsLeft: Map<number, number>, ends: ChatTurnEnd[]): Map<number, number> {
  return new Map(
    [...readsLeft]
      .filter(([durationMs, left]) => left > 1 && !hasEnd(ends, durationMs))
      .map(([durationMs, left]) => [durationMs, left - 1]),
  );
}
