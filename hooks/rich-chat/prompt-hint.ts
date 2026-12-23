import type { On } from "claude-code";

const RICH_CHAT_SECTION = {
  id: "vane:rich-chat",
  scope: "session",
  text: [
    "Replies in this session are drawn as rich terminal graphics.",
    "Use pipe tables with alignment for comparisons.",
    "Use GitHub alerts (> [!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]) for things that must not be missed.",
    'Use fenced code with a language, and title="path" when the code belongs to a file. Each code block has a copy button, so put anything the user will paste, such as a command, alone in its own block.',
    "When a flow, sequence, state or schema is easier to see than read, add one small ```mermaid block: flowchart, sequenceDiagram, stateDiagram-v2, classDiagram or erDiagram.",
    "When numbers are easier to see than read, add a ```mermaid chart: xychart-beta with bar or line for series, pie for shares of a whole. Give it a title that states the finding.",
    "Keep diagram labels short. Skip the graphics for simple answers.",
  ].join(" "),
} as const;

export function explainRichChat(on: On): void {
  on("prompt.compose", async (_$, e, next) => {
    const composed = await next(e);
    return { sections: [...composed.sections, RICH_CHAT_SECTION] };
  });
}
