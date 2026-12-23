import { describe, expect, test } from "claude-code/testing";

import { hasDetails, isOpen, toggled } from "../hooks/rich-chat/keys/details-row";
import {
  addRows,
  forgetRows,
  knownRows,
  noteGroup,
  noteMessage,
  shownMessageIds,
  toolRowOf,
  unreadRange,
} from "../hooks/rich-chat/keys/chat-memory";
import { registerChatKeys } from "../hooks/rich-chat/keys/register";
import { chatRow, ownerMessagesAbove } from "../hooks/rich-chat/keys/previous-message";

const SHOWN = { first: 0, last: 1, of: 2 };

const MESSAGES = [
  { role: "user", uuid: "ask-1", text: "fix the total" },
  { role: "assistant", uuid: "reply-1", text: "Done." },
  { role: "user", uuid: "ask-2", text: "<pasted_content>now the tax</pasted_content>" },
  { role: "user", uuid: "result-1", text: "" },
  { role: "user", uuid: "note-1", text: "<task-notification>done</task-notification>" },
  { role: "assistant", uuid: "reply-2", text: "The tax is right." },
] as const;

const ROWS = MESSAGES.map(chatRow);

describe("previous message", () => {
  test("the nearest message above the screen comes first", () => {
    expect(ownerMessagesAbove(ROWS, ["reply-2"])).toEqual(["ask-2", "ask-1"]);
    expect(ownerMessagesAbove(ROWS, ["ask-2", "reply-2"])).toEqual(["ask-1"]);
    expect(ownerMessagesAbove(ROWS, ["ask-1", "reply-1"])).toEqual([]);
  });

  test("an unknown screen starts from the newest message", () => {
    expect(ownerMessagesAbove(ROWS, [])).toEqual(["ask-2", "ask-1"]);
  });

  test("rows still marked as shown from an earlier place are ignored", () => {
    expect(ownerMessagesAbove(ROWS, ["ask-1", "reply-2"])).toEqual(["ask-2", "ask-1"]);
  });

  test("only the rows after the newest known one are read again", () => {
    expect(unreadRange()).toEqual({ last: 4096 });
    addRows(ROWS);
    expect(unreadRange()).toEqual({ after: "reply-2" });
    expect(knownRows()).toEqual(ROWS);
    forgetRows();
    expect(unreadRange()).toEqual({ last: 4096 });
  });

  test("a message that leaves the screen is forgotten", () => {
    noteMessage("ask-1", SHOWN);
    noteMessage("reply-1", SHOWN);
    noteMessage("ask-1", null);

    expect(shownMessageIds()).toEqual(["reply-1"]);
  });
});

describe("tool details", () => {
  test("a grouped call opens the row of its group", () => {
    noteGroup("group-row", ["read-1", "read-2"]);

    expect(toolRowOf("read-2")).toEqual({ openId: "read-1", requestId: "group-row" });
    expect(toolRowOf("script-1")).toEqual({ openId: "script-1", requestId: "script-1" });
  });

  test("the row opens, closes and keeps what was open inside it", () => {
    const opened = toggled(["call:read-1"]);

    expect(isOpen(opened)).toBe(true);
    expect(toggled(opened)).toEqual(["call:read-1"]);
  });

  test("inner calls, the wait for a script and a helper's calls are not the latest row", () => {
    expect(hasDetails({ tool: "REPL", tool_use_id: "script-1" })).toBe(true);
    expect(hasDetails({ tool: "Read", tool_use_id: "repl_1" })).toBe(false);
    expect(hasDetails({ tool: "Poll", tool_use_id: "poll-1" })).toBe(false);
    expect(hasDetails({ tool: "Bash", tool_use_id: "bash-1", agentId: "helper" })).toBe(false);
  });
});

test("only the two chords are listened to, and only at the prompt", () => {
  expect(matchersOf("ui.key")).toEqual([
    { component: "Prompt", key: "ctrl+x t" },
    { component: "Prompt", key: "ctrl+x u" },
  ]);
});

test("scripts are heard by name, as the engine asks", () => {
  expect(matchersOf("tool.call")).toEqual([
    { tool_use_id: /./ },
    { tool: "REPL", tool_use_id: /./ },
  ]);
});

function matchersOf(wanted: string): unknown[] {
  const heard: unknown[] = [];
  registerChatKeys(((event: string, matcher: unknown) => {
    if (event === wanted) heard.push(matcher);
  }) as never);
  return heard;
}
