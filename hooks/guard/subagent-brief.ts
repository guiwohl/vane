const FIELD_GUIDE = {
  GOAL: {
    meaning: "the one outcome that exists when this is done",
    example: "expired carts are rejected at checkout with a clear error",
  },
  DESIGN: {
    meaning: "the decision already taken and why, so the agent does not decide it again",
    example: "check expiry inside Cart.checkout(), because every entry point goes through it",
  },
  DOCTRINE: {
    meaning: "the coding rules that bind this work, written out in full",
    example: "no comments; names carry the meaning; no new dependencies",
  },
  SCOPE: {
    meaning: "what it may read or change, and what it must not touch",
    example: "may change src/cart/** and tests/cart/**; must not touch src/payments/**",
  },
  METHOD: {
    meaning: "how to do it, step by step",
    example: "write the failing test first, then the smallest change that makes it pass",
  },
  ACCEPTANCE: {
    meaning: "the exact command that proves it and the output that counts as passing",
    example: "npm test -- cart prints 0 failed",
  },
  REPORT: {
    meaning: "what comes back to you",
    example: "the diff and the verbatim output of the acceptance command",
  },
} as const;

type BriefField = keyof typeof FIELD_GUIDE;

const REQUIRED_FIELDS = {
  research: ["GOAL", "SCOPE"],
  review: ["GOAL", "SCOPE"],
  implementation: ["GOAL", "DESIGN", "DOCTRINE", "SCOPE", "METHOD", "ACCEPTANCE", "REPORT"],
} as const satisfies Record<string, readonly BriefField[]>;

type SpawnKind = keyof typeof REQUIRED_FIELDS;

const SPAWN_KINDS = Object.keys(REQUIRED_FIELDS) as SpawnKind[];
const KIND_CHOICES = SPAWN_KINDS.join(" | ");
const HEADINGS = ["KIND", ...Object.keys(FIELD_GUIDE)];

export type SpawnRequest = {
  name: string | undefined;
  description: string;
  prompt: string;
  subagentType: string | undefined;
};

export type CallStyle = "script" | "tool";

type Problem = { found: string; fix: string };

const MIN_NAME_WORDS = 2;
const MAX_NAME_WORDS = 4;
const NAME_SHAPE = new RegExp(
  `^[a-z0-9]+(-[a-z0-9]+){${MIN_NAME_WORDS - 1},${MAX_NAME_WORDS - 1}}$`,
);
const FALLBACK_NAME = "checkout-expiry-tests";
const ROLE_WORDS = new Set([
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
]);
const FILLER_WORDS = new Set(["a", "an", "the", "of", "for", "to", "in", "on", "and", "with"]);
const NUMBER_WORD = /^\d+$/;
const DIACRITICS = /\p{M}/gu;

export function refusalFor(request: SpawnRequest, style: CallStyle): string | undefined {
  const sections = sectionsOf(request.prompt);
  const kind = kindOf(sections);
  const problems = [
    ...nameProblems(request.name),
    ...kindProblems(sections),
    ...fieldProblems(kind, sections),
  ];
  if (problems.length === 0) return undefined;
  return refusalText(problems, correctedCall(request, sections, kind, style));
}

function refusalText(problems: Problem[], call: string): string {
  const count = problems.length === 1 ? "1 problem" : `${problems.length} problems`;
  return [
    `Subagent not started: ${count} to fix. Nothing ran, so fix the call and send it again.`,
    problems.map(({ found, fix }, index) => `${index + 1}. ${found}\n   Fix: ${fix}`).join("\n"),
    `Corrected call. What you already wrote is kept; replace every <...> with real content, and keep any other parameter you passed, such as model:\n\n${call}`,
    [
      "Rules:",
      `- name: ${MIN_NAME_WORDS} to ${MAX_NAME_WORDS} lowercase words joined by hyphens, ending in the thing the agent owns. It is a parameter of the Agent tool, next to prompt and description. It is accepted even when the tool's schema does not list it.`,
      `- prompt: each field starts its own line as FIELD: content. The content may continue on the lines below.`,
      ...SPAWN_KINDS.map((kind) => `- KIND: ${kind} needs ${REQUIRED_FIELDS[kind].join(", ")}.`),
      "- The subagent sees only the prompt, not this conversation. Write out everything it needs.",
    ].join("\n"),
  ].join("\n\n");
}

function nameProblems(name: string | undefined): Problem[] {
  if (name === undefined || name.trim() === "")
    return [
      {
        found: "`name` is missing.",
        fix: "add the `name` parameter to the Agent call itself, not a line inside the prompt.",
      },
    ];
  if (!NAME_SHAPE.test(name))
    return [
      {
        found: `\`name\` is ${JSON.stringify(name)}, which has the wrong shape.`,
        fix: `use ${MIN_NAME_WORDS} to ${MAX_NAME_WORDS} words of lowercase letters and digits, with one hyphen between words.`,
      },
    ];
  const words = name.split("-");
  const number = words.find((word) => NUMBER_WORD.test(word));
  if (number !== undefined)
    return [
      {
        found: `\`name\` is ${JSON.stringify(name)}, and "${number}" says nothing about the work.`,
        fix: `replace "${number}" with what sets this agent apart from the others.`,
      },
    ];
  const last = words.at(-1) ?? "";
  if (!ROLE_WORDS.has(last)) return [];
  return [
    {
      found: `\`name\` is ${JSON.stringify(name)}, which ends in the generic word "${last}".`,
      fix: "end it with the thing the agent produces or changes, such as tests, parser or report.",
    },
  ];
}

function kindProblems(sections: Sections): Problem[] {
  const written = sections.get("KIND");
  if (written !== undefined && isSpawnKind(written.toLowerCase())) return [];
  return [
    {
      found:
        written === undefined || written === ""
          ? "the prompt has no KIND."
          : `KIND is ${JSON.stringify(written)}, which is not an accepted kind.`,
      fix: `start the prompt with the line KIND: ${KIND_CHOICES} (pick one). Use implementation when it writes files, review when it judges existing work, research when it only finds things out.`,
    },
  ];
}

function isUnfilled(field: BriefField, sections: Sections): boolean {
  const written = sections.get(field) ?? "";
  return written === "" || written === placeholderOf(field);
}

function placeholderOf(field: BriefField): string {
  return `<${FIELD_GUIDE[field].meaning}>`;
}

function fieldProblems(kind: SpawnKind, sections: Sections): Problem[] {
  return REQUIRED_FIELDS[kind]
    .filter((field) => isUnfilled(field, sections))
    .map((field) => ({
      found: sections.has(field) ? `${field} is empty.` : `${field} is missing.`,
      fix: `add a line ${field}: with ${FIELD_GUIDE[field].meaning}. Example: ${FIELD_GUIDE[field].example}`,
    }));
}

type Sections = ReadonlyMap<string, string>;

const HEADING_LINE = new RegExp(
  `^\\s*(?:#{1,6}\\s+)?(?:\\*\\*|__)?(${HEADINGS.join("|")})(?:\\*\\*|__)?\\s*(?::|$)(?:\\*\\*|__)?\\s*(.*)$`,
);

function sectionsOf(prompt: string): Sections {
  const sections = new Map<string, string>();
  let current: string | undefined;
  for (const line of prompt.split(/\r?\n/)) {
    const [, heading, rest = ""] = HEADING_LINE.exec(line) ?? [];
    if (heading !== undefined) {
      current = heading;
      sections.set(heading, rest.trim());
    } else if (current !== undefined) {
      sections.set(current, `${sections.get(current) ?? ""}\n${line}`.trim());
    }
  }
  const kind = sections.get("KIND");
  if (kind !== undefined) sections.set("KIND", kind.split("\n")[0]?.trim() ?? "");
  return sections;
}

function isSpawnKind(kind: string): kind is SpawnKind {
  return Object.hasOwn(REQUIRED_FIELDS, kind);
}

function kindOf(sections: Sections): SpawnKind {
  const written = (sections.get("KIND") ?? "").toLowerCase();
  if (isSpawnKind(written)) return written;
  const writesCode = ["DESIGN", "METHOD", "ACCEPTANCE"].some((field) => sections.has(field));
  return writesCode ? "implementation" : "research";
}

function correctedCall(
  request: SpawnRequest,
  sections: Sections,
  kind: SpawnKind,
  style: CallStyle,
): string {
  const fields = [
    `  name: ${JSON.stringify(suggestedName(request))},`,
    `  description: ${JSON.stringify(request.description)},`,
    ...(request.subagentType === undefined
      ? []
      : [`  subagent_type: ${JSON.stringify(request.subagentType)},`]),
    `  prompt: ${promptLiteral(correctedPrompt(request.prompt, sections, kind), style)},`,
  ];
  return style === "script"
    ? ["await tools.Agent({", ...fields, "})"].join("\n")
    : ["Agent({", ...fields, "})"].join("\n");
}

function promptLiteral(prompt: string, style: CallStyle): string {
  if (style === "tool") return JSON.stringify(prompt);
  const lines = prompt.split("\n").map((line) => `    ${JSON.stringify(line)},`);
  return ["[", ...lines, '  ].join("\\n")'].join("\n");
}

const KEPT_FIELD_CHARS = 160;

function correctedPrompt(prompt: string, sections: Sections, kind: SpawnKind): string {
  const lines = REQUIRED_FIELDS[kind].map((field) => {
    const written = sections.get(field) ?? "";
    return `${field}: ${isUnfilled(field, sections) ? placeholderOf(field) : kept(written)}`;
  });
  const hasFields = Object.keys(FIELD_GUIDE).some((field) => sections.has(field));
  const original = hasFields || prompt.trim() === "" ? [] : [kept(prompt.trim())];
  return [`KIND: ${kind}`, ...lines, ...original].join("\n");
}

function kept(text: string): string {
  const line = text.replace(/\s+/g, " ");
  if (line.length <= KEPT_FIELD_CHARS) return line;
  return `${line.slice(0, KEPT_FIELD_CHARS)}<...the rest of what you wrote>`;
}

function suggestedName({ name, description }: SpawnRequest): string {
  if (nameProblems(name).length === 0) return name ?? FALLBACK_NAME;
  const candidates = [name ?? "", description].map(nameFrom);
  return candidates.find((candidate) => nameProblems(candidate).length === 0) ?? FALLBACK_NAME;
}

function nameFrom(text: string): string {
  return text
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "" && !FILLER_WORDS.has(word))
    .filter((word) => !ROLE_WORDS.has(word) && !NUMBER_WORD.test(word))
    .slice(0, MAX_NAME_WORDS)
    .join("-");
}
