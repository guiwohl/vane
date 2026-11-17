import type { EngineInterface, On } from "claude-code";

const BRIEF_FIELD_MEANINGS = {
  GOAL: "the one outcome, what exists when this is done",
  DESIGN: "the architecture decision already taken, and why, which the subagent does not re-decide",
  DOCTRINE:
    "the rules that bind this slice, written out, always including no comments and names carry the meaning",
  SCOPE: "the files it may change and the files it must not touch",
  METHOD: "the failing test first, then the implementation that makes it pass",
  ACCEPTANCE: "the exact command that proves it and the output that counts as passing",
  REPORT: "the diff and the verbatim output of that command",
};

type BriefField = keyof typeof BRIEF_FIELD_MEANINGS;

const REQUIRED_BRIEF_FIELDS = {
  research: ["GOAL", "SCOPE"],
  review: ["GOAL", "SCOPE"],
  implementation: ["GOAL", "DESIGN", "DOCTRINE", "SCOPE", "METHOD", "ACCEPTANCE", "REPORT"],
} satisfies Record<string, BriefField[]>;

type SpawnKind = keyof typeof REQUIRED_BRIEF_FIELDS;

const SPAWN_KINDS = Object.keys(REQUIRED_BRIEF_FIELDS);

function isSpawnKind(kind: string | undefined): kind is SpawnKind {
  return kind !== undefined && kind in REQUIRED_BRIEF_FIELDS;
}

const FILE_WRITING_TOOLS = ["Write", "Edit", "NotebookEdit"];

function spawnKindOf(prompt: string): string | undefined {
  return /^\s*KIND:\s*(\w+)/m.exec(prompt)?.[1]?.toLowerCase();
}

function missingFieldsOf(kind: SpawnKind, prompt: string): BriefField[] {
  const required: BriefField[] = REQUIRED_BRIEF_FIELDS[kind];
  return required.filter((field) => !new RegExp(`^\\s*${field}\\b`, "m").test(prompt));
}

const REFUSED_LABEL = "Refused:";
const WHY_LABEL = "Why:";
const FIX_LABEL = "Fix:";

type Refusal = { refused: string; why: string; fix: string };

function refusalText({ refused, why, fix }: Refusal): string {
  return [`${REFUSED_LABEL} ${refused}`, `${WHY_LABEL} ${why}`, `${FIX_LABEL} ${fix}`].join("\n\n");
}

const MIN_NAME_WORDS = 2;
const MAX_NAME_WORDS = 4;
const NAME_SHAPE = new RegExp(
  `^[a-z0-9]+(-[a-z0-9]+){${MIN_NAME_WORDS - 1},${MAX_NAME_WORDS - 1}}$`,
);
const NAME_RULE = "lowercase letters and digits, single hyphens between words, two to four words";
const NAME_IS_TOOL_INPUT =
  "`name` is an input of the Agent tool itself, alongside `prompt` and `description`, not a line inside the prompt.";
const EXAMPLE_NAME = "call-overlay-width-tests";
const GENERIC_NAME_WORDS = [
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
const NUMBER_WORD = /^\d+$/;

const MISSING_NAME_REFUSAL: Refusal = {
  refused: "the spawn has no name.",
  why: "the name is the address SendMessage routes by and the label the user reads for the whole session, so an unnamed agent cannot be reached or recognised afterwards.",
  fix: `pass \`name\`. ${NAME_IS_TOOL_INPUT} Call the tool with \`name: "${EXAMPLE_NAME}"\` next to \`prompt\` and \`description\`.`,
};

function misshapenNameRefusal(name: string): Refusal {
  return {
    refused: `the name ${JSON.stringify(name)} is not in the required shape.`,
    why: "one spelling keeps the name usable as an address and readable in the pane.",
    fix: `respell the name as ${NAME_RULE}, such as \`${EXAMPLE_NAME}\`. ${NAME_IS_TOOL_INPUT}`,
  };
}

function numberedNameRefusal(name: string, word: string): Refusal {
  return {
    refused: `the name ${JSON.stringify(name)} uses the number "${word}" as a word.`,
    why: "a number names nothing, so a name like `worker-1` tells the user nothing a month later.",
    fix: `replace the number "${word}" with the word for what that agent actually does.`,
  };
}

function genericNameRefusal(name: string, word: string): Refusal {
  return {
    refused: `the name ${JSON.stringify(name)} ends in the generic word "${word}".`,
    why: "the last word is the head noun, so it has to name the thing the agent owns rather than its role.",
    fix: `end the name with what the agent produces or changes, such as \`${EXAMPLE_NAME}\`. A generic word earlier in the name is fine when the whole name is specific: \`backlog-task-sync\` passes.`,
  };
}

function nameRefusalOf(name: string | undefined): Refusal | undefined {
  if (name === undefined || name.trim() === "") return MISSING_NAME_REFUSAL;
  if (!NAME_SHAPE.test(name)) return misshapenNameRefusal(name);
  const words = name.split("-");
  const numberWord = words.find((word) => NUMBER_WORD.test(word));
  if (numberWord !== undefined) return numberedNameRefusal(name, numberWord);
  const last = words[words.length - 1] ?? "";
  if (!GENERIC_NAME_WORDS.includes(last)) return undefined;
  return genericNameRefusal(name, last);
}

function indefiniteArticleOf(word: string): string {
  return /^[aeiou]/.test(word) ? "an" : "a";
}

function kindFieldsSentence(): string {
  return Object.entries(REQUIRED_BRIEF_FIELDS)
    .map(
      ([kind, fields]) => `${indefiniteArticleOf(kind)} ${kind} spawn carries ${fields.join(", ")}`,
    )
    .join("; ")
    .replace(/^a/, "A")
    .concat(".");
}

function unknownKindRefusal(kind: string | undefined): Refusal {
  const found =
    kind === undefined
      ? "the prompt has no KIND line."
      : `the kind "${kind}" is not one of the accepted kinds.`;
  const accepted = SPAWN_KINDS.join(" | ");
  return {
    refused: found,
    why: "the kind decides which fields the brief must carry.",
    fix: `start the prompt with a line \`KIND: ${accepted}\`. ${kindFieldsSentence()}`,
  };
}

function missingFieldsRefusal(kind: SpawnKind, missing: BriefField[]): Refusal {
  const lines = missing.map((field) => `${field}: ${BRIEF_FIELD_MEANINGS[field]}`);
  return {
    refused: `the ${kind} brief is missing ${missing.join(", ")}.`,
    why: "a missing field is the design failing to reach the agent writing the code.",
    fix: `add each missing field as a line starting at the beginning of a line.\n${lines.join("\n")}`,
  };
}

async function isConstitutionEnabled($: EngineInterface): Promise<boolean> {
  return (await $.env.get("CLAUDE_CONSTITUTION")) === "1";
}

export function registerDoctrine(on: On): void {
  let filesWritten = false;
  let leadRanCommandSinceWrite = false;

  const recordToolUse = (toolName: string, agentId: string | undefined): void => {
    if (FILE_WRITING_TOOLS.includes(toolName)) {
      filesWritten = true;
      leadRanCommandSinceWrite = false;
    } else if (toolName === "Bash" && agentId === undefined) {
      leadRanCommandSinceWrite = true;
    }
  };

  on("classic.PreToolUse", { tool: "Agent" }, async ($, e, next) => {
    if (!(await isConstitutionEnabled($))) return next(e);
    const nameRefusal = nameRefusalOf(e.name);
    if (nameRefusal !== undefined) return { deny: refusalText(nameRefusal) };
    const kind = spawnKindOf(e.prompt);
    if (!isSpawnKind(kind)) return { deny: refusalText(unknownKindRefusal(kind)) };
    const missing = missingFieldsOf(kind, e.prompt);
    if (missing.length === 0) return next(e);
    return { deny: refusalText(missingFieldsRefusal(kind, missing)) };
  });

  on("classic.PostToolUse", { hook_event_name: "PostToolUse" }, async ($, e, next) => {
    if (await isConstitutionEnabled($)) recordToolUse(e.tool_name, e.agent_id);
    return next(e);
  });

  on(
    "classic.PostToolUseFailure",
    { hook_event_name: "PostToolUseFailure" },
    async ($, e, next) => {
      if (await isConstitutionEnabled($)) recordToolUse(e.tool_name, e.agent_id);
      return next(e);
    },
  );

  on("classic.Stop", { hook_event_name: "Stop" }, async ($, e, next) => {
    if (!(await isConstitutionEnabled($))) return next(e);
    if (!e.stop_hook_active && filesWritten && !leadRanCommandSinceWrite)
      return {
        ...(await next(e)),
        block:
          "Files were written and you have run no command since. Run the check yourself, read the output, then report the real status.",
      };
    return next(e);
  });

  on(
    "classic.SessionStart",
    { source: ["startup", "resume", "clear", "fork"] },
    async (_$, e, next) => {
      filesWritten = false;
      leadRanCommandSinceWrite = false;
      return next(e);
    },
  );
}
