import { describe, expect, mock, test } from "claude-code/testing";
import type { On, ToolCallResult } from "claude-code";
import type { Engine } from "claude-code/testing";

const BRIEF = "KIND: research\n\nGOAL\nfind it\n\nSCOPE\nread only";
const GOOD_NAME = "parser-fix-review";
const NAME_RULE = "lowercase letters and digits, single hyphens between words, two to four words";
const NAME_IS_TOOL_INPUT =
  "`name` is an input of the Agent tool itself, alongside `prompt` and `description`, not a line inside the prompt";
const PARTS = ["Refused:", "Why:", "Fix:"];
const FIELD_NAMES = ["GOAL", "DESIGN", "DOCTRINE", "SCOPE", "METHOD", "ACCEPTANCE", "REPORT"];
const PARTIAL_IMPLEMENTATION_BRIEF = "KIND: implementation\n\nGOAL\nship it\n\nSCOPE\none file";
const KIND_FIELDS_SENTENCE =
  "A research spawn carries GOAL, SCOPE; a review spawn carries GOAL, SCOPE; an implementation spawn carries GOAL, DESIGN, DOCTRINE, SCOPE, METHOD, ACCEPTANCE, REPORT.";
const GENERIC_WORDS = [
  "agent",
  "subagent",
  "sub",
  "helper",
  "worker",
  "task",
  "job",
  "thing",
  "stuff",
  "bot",
];
const MISSHAPEN_NAMES = [
  "scout",
  "Parser-Fix",
  "parser_fix",
  "a-b-c-d-e",
  "parser--fix",
  "parser-fix-",
  " parser-fix ",
  "parser-fix\n",
];
const NUMBERED_NAMES = ["parser-fix-2", "worker-1-review", "7-parser"];
const LEGITIMATE_NAMES = [
  "parser-fix",
  "parser-fix-review",
  "a-b-c-d",
  "backlog-task-sync",
  "git-run-tracker",
  "job-queue-retry",
  "http2-header-parse",
];

describe("the subagent spawn gate", () => {
  test("N1 a spawn with no name is refused and told to give one", async ($, on) => {
    constitutionOn(on);

    const result = await spawn($, undefined);

    expectThreeParts(result.deny);
    expect(result.deny).toContain("Refused: the spawn has no name");
    expect(result.deny).toContain(NAME_IS_TOOL_INPUT);
    expect(result.deny).toContain('name: "call-overlay-width-tests"');
  });

  test("N2 a blank name is refused like a missing one", async ($, on) => {
    constitutionOn(on);

    const result = await spawn($, "   ");

    expectThreeParts(result.deny);
    expect(result.deny).toContain("Refused: the spawn has no name");
  });

  for (const name of MISSHAPEN_NAMES) {
    test(`N3 the name ${JSON.stringify(name)} is refused as not the required shape`, async ($, on) => {
      constitutionOn(on);

      const result = await spawn($, name);

      expectThreeParts(result.deny);
      expect(result.deny).toContain(`Refused: the name ${JSON.stringify(name)}`);
      expect(result.deny).toContain(NAME_RULE);
      expect(result.deny).toContain(NAME_IS_TOOL_INPUT);
    });
  }

  for (const word of GENERIC_WORDS) {
    test(`N4 a name ending in the generic word ${word} is refused and the word is named`, async ($, on) => {
      constitutionOn(on);

      const result = await spawn($, `parser-${word}`);

      expectThreeParts(result.deny);
      expect(result.deny).toContain(`"parser-${word}"`);
      expect(result.deny).toContain(`"${word}"`);
      expect(result.deny).toContain("backlog-task-sync");
    });
  }

  test("N5 a good name passes on to the brief check", async ($, on) => {
    constitutionOn(on);

    const passed = await spawn($, GOOD_NAME);
    const refusedBrief = await spawn($, GOOD_NAME, "no kind line");

    expect(passed.deny).toBeUndefined();
    expectThreeParts(refusedBrief.deny);
    expect(refusedBrief.deny).toContain("research | review | implementation");
    expect(refusedBrief.deny).toContain(KIND_FIELDS_SENTENCE);
  });

  test("N9 an unknown kind is quoted and refused with the accepted values", async ($, on) => {
    constitutionOn(on);

    const result = await spawn($, GOOD_NAME, "KIND: wizardry\n\nGOAL\nx");

    expectThreeParts(result.deny);
    expect(result.deny).toContain('"wizardry"');
    expect(result.deny).toContain("research | review | implementation");
    expect(result.deny).toContain(KIND_FIELDS_SENTENCE);
  });

  test("N10 a brief missing fields is told only the missing ones", async ($, on) => {
    constitutionOn(on);

    const result = await spawn($, GOOD_NAME, PARTIAL_IMPLEMENTATION_BRIEF);

    expectThreeParts(result.deny);
    expect(result.deny).toContain("implementation");
    for (const field of ["DESIGN", "DOCTRINE", "METHOD", "ACCEPTANCE", "REPORT"])
      expect(result.deny).toContain(field);
    for (const field of ["GOAL", "SCOPE"]) expect(result.deny).not.toContain(field);
    expect(result.deny).toContain("starting at the beginning of a line");
    expect(result.deny).toContain("DESIGN: the architecture decision already taken");
  });

  test("N11 a complete brief passes", async ($, on) => {
    constitutionOn(on);

    const fullBrief = `KIND: implementation\n${FIELD_NAMES.map((field) => `${field}\nx`).join("\n")}`;
    const result = await spawn($, GOOD_NAME, fullBrief);

    expect(result.deny).toBeUndefined();
  });

  test("N6 with the constitution off a nameless spawn passes", async ($, on) => {
    worldOf(on, {});

    const result = await spawn($, undefined);

    expect(result.deny).toBeUndefined();
  });

  for (const name of LEGITIMATE_NAMES) {
    test(`N7 the name ${name} is not refused, whatever its first or middle words`, async ($, on) => {
      constitutionOn(on);

      const result = await spawn($, name);

      expect(result.deny).toBeUndefined();
    });
  }

  for (const name of NUMBERED_NAMES) {
    test(`N8 the name ${name} is refused for holding a number as a word`, async ($, on) => {
      constitutionOn(on);

      const result = await spawn($, name);

      const digitWord = name.split("-").find((word) => /^\d+$/.test(word));
      expectThreeParts(result.deny);
      expect(result.deny).toContain(`"${name}"`);
      expect(result.deny).toContain(`"${digitWord}"`);
      expect(result.deny).toContain("replace the number");
    });
  }
});

function expectThreeParts(deny: string | undefined): void {
  expect(deny).toBeDefined();
  const text = deny ?? "";
  const positions = PARTS.map((part) => text.indexOf(`\n\n${part} `) + 2);
  expect(text.startsWith("Refused: ")).toBe(true);
  expect(positions[1]).toBeGreaterThan(0);
  expect(positions[2]).toBeGreaterThan(positions[1] ?? 0);
}

function worldOf(on: On, variables: Record<string, string>): void {
  mock.env(on, variables);
  on("tool.call", () => ({ result: "ok", text: "ok", ref: 1 }));
}

function constitutionOn(on: On): void {
  worldOf(on, { CLAUDE_CONSTITUTION: "1" });
}

async function spawn(
  $: Engine,
  name: string | undefined,
  prompt: string = BRIEF,
): Promise<{ deny?: string }> {
  const call = $.tool.call as (e: object) => Promise<ToolCallResult>;
  const result = await call({
    tool: "Agent",
    description: "d",
    prompt,
    ...(name === undefined ? {} : { name }),
  });
  return result.isError === true ? { deny: result.text } : {};
}
