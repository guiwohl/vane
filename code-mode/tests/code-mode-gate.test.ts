import { describe, expect, test } from "claude-code/testing";
import type { On } from "claude-code";

import { register } from "../hooks/register";

const EVENTS_THAT_TURN_CODE_MODE_OFF = [
  "tool.call",
  "tool.check",
  "tool.judge",
  "tool.run",
  "agent.call",
  "agent.spawn",
  "classic.PreToolUse",
  "classic.PostToolUse",
  "classic.PostToolUseFailure",
  "classic.PermissionRequest",
  "classic.PermissionDenied",
  "classic.PostToolBatch",
];

function registeredEvents(options: Record<string, unknown>): string[] {
  const events: string[] = [];
  const recordingOn = ((pattern: string) => {
    events.push(pattern);
    return { off: () => undefined };
  }) as unknown as On;
  register(recordingOn, options as Parameters<typeof register>[1]);
  return events;
}

describe("the events the code-mode plugin listens to", () => {
  test("CM1 none of them is an event that makes Claude Code turn Code Mode off, a list confirmed by launching Claude Code 2.1.326 with Code Mode on", () => {
    const blocking = registeredEvents({}).filter((event) =>
      EVENTS_THAT_TURN_CODE_MODE_OFF.includes(event),
    );

    expect(blocking).toEqual([]);
  });

  test("CM2 the render probe option adds no such event either", () => {
    const blocking = registeredEvents({ probe: true }).filter((event) =>
      EVENTS_THAT_TURN_CODE_MODE_OFF.includes(event),
    );

    expect(blocking).toEqual([]);
  });
});
