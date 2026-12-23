import { describe, expect, test } from "claude-code/testing";

import { refusalFor } from "../hooks/guard/subagent-brief";

const COMPLETE = {
  name: "cart-expiry-tests",
  description: "Test cart expiry",
  subagentType: undefined,
  prompt:
    "KIND: implementation\nGOAL: a\nDESIGN: b\nDOCTRINE: c\nSCOPE: d\nMETHOD: e\nACCEPTANCE: f\nREPORT: g",
};

describe("the subagent brief check", () => {
  test("a complete brief is accepted", () => {
    expect(refusalFor(COMPLETE, "script")).toBe(undefined);
  });

  test("markdown headings with content on the next line are accepted", () => {
    const prompt = "## KIND: review\n**GOAL:** judge it\n### SCOPE\nsrc only";
    expect(refusalFor({ ...COMPLETE, prompt }, "tool")).toBe(undefined);
  });

  test("every problem is listed at once with a corrected call", () => {
    const refusal = refusalFor(
      {
        name: undefined,
        description: "Find the cart parser",
        subagentType: "Explore",
        prompt: "Look for the parser",
      },
      "script",
    );
    expect(refusal).toContain("4 problems");
    expect(refusal).toContain("await tools.Agent({");
    expect(refusal).toContain('name: "find-cart-parser"');
    expect(refusal).toContain("Look for the parser");
  });

  test("an empty field is refused as empty", () => {
    const prompt = "KIND: research\nGOAL:\nSCOPE: src";
    expect(refusalFor({ ...COMPLETE, prompt }, "tool")).toContain("GOAL is empty.");
  });

  test("the suggested template sent back unfilled is refused", () => {
    const prompt =
      "KIND: research\nGOAL: <the one outcome that exists when this is done>\nSCOPE: src";
    expect(refusalFor({ ...COMPLETE, prompt }, "tool")).toContain("GOAL is empty.");
  });

  for (const name of ["scout", "Parser-Fix", "parser-fix-2", "cart-helper", "a-b-c-d-e"])
    test(`the name ${name} is refused`, () => {
      expect(refusalFor({ ...COMPLETE, name }, "tool")).toContain("1 problem to fix");
    });
});
