import type { On, PromptDecoration } from "claude-code";

import { palette } from "../shared/palette";

const MARKS = [
  { pattern: /^\/[\w:-]+/g, color: palette.tool },
  { pattern: /(?<=^|\s)@[^\s]+/g, color: palette.identifier },
  { pattern: /\bultra(?:think|code)\b/gi, color: palette.keyword },
] as const;

export function draftMarks(text: string): PromptDecoration[] {
  return MARKS.flatMap(({ pattern, color }) =>
    Array.from(text.matchAll(pattern), (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      color,
    })),
  );
}

export function highlightDraft(on: On): void {
  on("prompt.edit", async (_$, e, next) => {
    const box = await next(e);
    return { ...box, decorations: [...(box.decorations ?? []), ...draftMarks(box.text)] };
  });

  on("prompt.change", async ($, e, next) => {
    const result = await next(e);
    await $.prompt.paint({ text: e.text, decorations: draftMarks(e.text) });
    return result;
  });
}
