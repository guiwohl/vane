import type { On, SessionMessage } from "claude-code";
import type { Engine } from "claude-code/testing";

export type PlayedCall = { tool: string } & Record<string, unknown>;

const FAILING_COMMAND = "fail";

export type TranscriptWorld = { messages: SessionMessage[]; played: number };

export function transcriptWorldOf(on: On): TranscriptWorld {
  const world: TranscriptWorld = { messages: [], played: 0 };
  on("session.messages", () => ({ value: world.messages }));
  on("turn.step", async function* (_$, e) {
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: "end_turn",
      usage: null,
    };
  });
  return world;
}

export async function playCalls(
  $: Engine,
  world: TranscriptWorld,
  calls: PlayedCall[],
): Promise<void> {
  const answered = calls.map(({ tool, ...input }) => {
    world.played += 1;
    const isFailure = tool === "Bash" && input.command === FAILING_COMMAND;
    return {
      tool_use_id: `played-${world.played}`,
      tool,
      input,
      text: isFailure ? "boom" : "ok",
      ...(isFailure ? { isError: true as const } : {}),
    };
  });
  world.messages = [...world.messages, { role: "assistant", text: "", toolUses: answered }];
  const stream = $.turn.step({
    turnId: "played-turn",
    index: world.played,
    model: "opus",
    messageCount: world.messages.length,
  });
  for await (const _chunk of stream) continue;
}
