import { describe, expect, test } from "claude-code/testing";

import { draftMarks } from "../hooks/prompt-box/draft-marks";

describe("prompt box", () => {
  test("commands, files and ultrathink are marked, an email is not", () => {
    const text = "/review @src/a.ts me@home.dev ultrathink";

    expect(draftMarks(text).map(({ start, end }) => text.slice(start, end))).toEqual([
      "/review",
      "@src/a.ts",
      "ultrathink",
    ]);
  });
});
