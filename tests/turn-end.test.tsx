import { describe, expect, mock, test } from "claude-code/testing";
import type { Engine, MockClock } from "claude-code/testing";
import type { On } from "claude-code";

import { sameEnds, turnEndText, turnEndsIn } from "../hooks/rich-chat/messages/turn-end";

const AT_14_32 = Date.UTC(2026, 0, 5, 17, 32);
const MINUTE = 60_000;
const TOOK = 134_000;
const RETRY_MS = 500;
const READS = 4;
const TRANSCRIPT = "/work/session.jsonl";

describe("the end of a turn", () => {
  test("the hour is Brasília's all year", () => {
    const july = Date.UTC(2026, 6, 5, 2, 5);

    expect(turnEndText([{ endedAt: AT_14_32, durationMs: TOOK }], TOOK)).toBe(
      "finished 14:32 · took 2m 14s",
    );
    expect(turnEndText([{ endedAt: july, durationMs: TOOK }], TOOK)).toBe(
      "finished 23:05 · took 2m 14s",
    );
  });

  test("a line one millisecond off a record has no time", () => {
    expect(turnEndText([{ endedAt: AT_14_32, durationMs: TOOK }], TOOK + 1)).toBe("took 2m 14s");
  });

  test("equal ends are no change", () => {
    const end = { endedAt: AT_14_32, durationMs: TOOK };

    expect(sameEnds([end], [{ ...end }])).toBe(true);
    expect(sameEnds([end], [])).toBe(false);
    expect(sameEnds([end], [{ ...end, endedAt: 0 }])).toBe(false);
  });
});

describe("turn ends in the transcript", () => {
  test("each record gives its exact duration and moment, in order", () => {
    const text = [recordOf(TOOK, AT_14_32), recordOf(8114, AT_14_32 + MINUTE)].join("\n");

    expect(turnEndsIn(`${text}\n`)).toEqual([
      { endedAt: AT_14_32, durationMs: TOOK },
      { endedAt: AT_14_32 + MINUTE, durationMs: 8114 },
    ]);
  });

  test("anything that is not a whole record is ignored", () => {
    const timestamp = new Date(AT_14_32).toISOString();
    const record = { type: "system", subtype: "turn_duration", durationMs: TOOK, timestamp };
    const lines = [
      JSON.stringify({ type: "user", timestamp, message: { content: recordOf(TOOK, 0) } }),
      JSON.stringify({ ...record, type: "user" }),
      JSON.stringify({ ...record, subtype: "other" }),
      JSON.stringify({ ...record, durationMs: "134000" }),
      JSON.stringify({ ...record, durationMs: null }),
      JSON.stringify({ ...record, timestamp: "yesterday" }),
      JSON.stringify({ ...record, timestamp: undefined }),
      recordOf(TOOK, AT_14_32).slice(0, -9),
      "null",
      "",
    ];

    expect(turnEndsIn(lines.join("\n"))).toEqual([]);
  });
});

describe("the turn end line", () => {
  test("a live line gains its time when its record appears on the second read", async ($, on) => {
    const world = await worldOf($, on, ["", recordOf(TOOK, AT_14_32)]);
    const line = await mountLine($, "line-1", TOOK);
    expect(textIn(await line.drawn())).toBe("took 2m 14s");

    await world.clock.advance(1);
    expect(textIn(await line.drawn())).toBe("took 2m 14s");
    await world.clock.advance(RETRY_MS);

    expect(textIn(await line.drawn())).toBe("finished 14:32 · took 2m 14s");
    await world.clock.advance(MINUTE);
    expect(world.reads()).toBe(2);
    expect(world.writes()).toBe(1);
  });

  test("a resumed session with many lines reads once", async ($, on) => {
    const turns = Array.from({ length: 30 }, (_, i) => i);
    const records = turns.map((i) => recordOf(TOOK + i, AT_14_32 + i * MINUTE)).join("\n");
    const world = await worldOf($, on, [records]);

    const lines = await Promise.all(turns.map((i) => mountLine($, `line-${i}`, TOOK + i)));
    await world.clock.advance(MINUTE);

    expect(textIn(await lines[0]!.drawn())).toStartWith("finished 14:32");
    expect(textIn(await lines[29]!.drawn())).toStartWith("finished 15:01");
    expect(world.reads()).toBe(1);
    expect(world.writes()).toBe(1);
  });

  test("a line that never gets a record stops asking, even when drawn again", async ($, on) => {
    const world = await worldOf($, on, [recordOf(TOOK, AT_14_32)]);
    const line = await mountLine($, "line-1", TOOK + 1);

    for (let i = 0; i < 2 * READS; i++) await world.clock.advance(RETRY_MS);
    await line.unmount();
    const again = await mountLine($, "line-1", TOOK + 1);
    await world.clock.advance(MINUTE);

    expect(textIn(await again.drawn())).toBe("took 2m 14s");
    expect(world.reads()).toBe(READS);
    expect(world.writes()).toBe(1);
  });

  test("a turn after a line gave up is still looked for", async ($, on) => {
    const missing = Array.from({ length: READS }, () => "");
    const world = await worldOf($, on, [...missing, recordOf(TOOK, AT_14_32)]);
    await mountLine($, "line-1", TOOK + 1);
    for (let i = 0; i < 2 * READS; i++) await world.clock.advance(RETRY_MS);

    const newer = await mountLine($, "line-2", TOOK);
    await world.clock.advance(1);

    expect(textIn(await newer.drawn())).toBe("finished 14:32 · took 2m 14s");
  });
});

type World = { clock: MockClock; reads: () => number; writes: () => number };

async function worldOf($: Engine, on: On, transcripts: string[]): Promise<World> {
  let reads = 0;
  let writes = 0;
  const clock = mock.clock(on, { now: AT_14_32 });
  on("classic.SessionStart", () => ({}));
  on("process.run", (_, e) => {
    if (!e.argv.some((part) => part.includes("turn_duration"))) return answered("");
    expect(e.argv.at(-1)).toBe(TRANSCRIPT);
    const stdout = transcripts[Math.min(reads, transcripts.length - 1)]!;
    reads++;
    return answered(stdout);
  });
  on("state.set", (_, e, next) => {
    if (e.key === "chatTurnEnds") writes++;
    return next(e);
  });
  await $.classic.SessionStart({ source: "resume", transcript_path: TRANSCRIPT });
  return { clock, reads: () => reads, writes: () => writes };
}

function answered(stdout: string) {
  return {
    value: {
      stdout,
      stderr: "",
      exitCode: stdout === "" ? 1 : 0,
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  };
}

function recordOf(durationMs: number, endedAt: number): string {
  const timestamp = new Date(endedAt).toISOString();
  return JSON.stringify({ type: "system", subtype: "turn_duration", durationMs, timestamp });
}

function mountLine($: Engine, requestId: string, durationMs: number) {
  return $.ui.mount({
    plugin: "vane",
    surface: "terminal",
    component: "TurnDuration",
    requestId,
    props: { word: "Baked", durationMs },
    viewport: { columns: 120, rows: 40 },
  });
}

function textIn(node: unknown): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textIn).join("");
  if (typeof node !== "object" || node === null) return "";
  return textIn((node as { children?: unknown }).children);
}
