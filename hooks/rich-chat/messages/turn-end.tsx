import type { ElementTable, RenderElement } from "claude-code";

import type { ChatTurnEnd } from "../../../types";
import { formatDuration } from "../../shared/format";
import { palette } from "../../shared/palette";
import { TEXT_COLUMN } from "../layout";

export const TURN_END_ENTRY = '"subtype":"turn_duration"';

const brasiliaClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

export function turnEndsIn(transcript: string): ChatTurnEnd[] {
  return transcript.split("\n").flatMap(turnEndOf);
}

export function sameEnds(some: ChatTurnEnd[], others: ChatTurnEnd[]): boolean {
  return (
    some.length === others.length &&
    some.every(
      ({ endedAt, durationMs }, i) =>
        endedAt === others[i]?.endedAt && durationMs === others[i].durationMs,
    )
  );
}

export function hasEnd(ends: ChatTurnEnd[], durationMs: number): boolean {
  return ends.some((end) => end.durationMs === durationMs);
}

export function turnEndText(ends: ChatTurnEnd[], durationMs: number): string {
  const took = `took ${formatDuration(durationMs)}`;
  const end = ends.findLast((one) => one.durationMs === durationMs);
  return end === undefined ? took : `finished ${brasiliaClock.format(end.endedAt)} · ${took}`;
}

export function turnEndLine({ Box, Text }: ElementTable, text: string): RenderElement {
  return (
    <Box marginTop={1} marginLeft={TEXT_COLUMN}>
      <Text color={palette.muted}>{text}</Text>
    </Box>
  );
}

function turnEndOf(line: string): ChatTurnEnd[] {
  const { type, subtype, durationMs, timestamp } = recordIn(line);
  if (type !== "system" || subtype !== "turn_duration") return [];
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs)) return [];
  const endedAt = typeof timestamp === "string" ? Date.parse(timestamp) : NaN;
  return Number.isNaN(endedAt) ? [] : [{ endedAt, durationMs }];
}

function recordIn(line: string): Record<string, unknown> {
  try {
    return (JSON.parse(line) ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}
