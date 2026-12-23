import type { RenderElement } from "claude-code";

import type { Fills } from "../../shared/palette";
import type { Ui } from "./activity-look";
import type { SourceLook } from "./call-detail";
import { foldedBlock } from "./folded-block";
import type { Fold } from "./folded-block";

const FOLDED_LINES = 16;
const FULL_LINES = 1000;
const MAX_LINE_CHARS = 2000;
const FULL_CHARS = 40_000;

type TextBlockSpec = {
  text: string;
  look: SourceLook | null;
  width: number;
  fills: Fills;
  fold: Fold;
};

export function textBlock(ui: Ui, spec: TextBlockSpec): RenderElement {
  const { Box, Code, Text } = ui;
  const { width, look, fills, fold } = spec;
  const lines = spec.text.split("\n").map((line) => line.slice(0, MAX_LINE_CHARS));
  const size = { width, fold, total: lines.length, foldedTo: FOLDED_LINES };
  return foldedBlock(
    ui,
    { ...size, fullTo: Math.max(FOLDED_LINES, linesWithin(lines)) },
    (count) => {
      const shown = lines.slice(0, count).join("\n");
      return (
        <Box width={width}>
          {look === null ? (
            <Text color={fills.prose} wrap="wrap">
              {shown}
            </Text>
          ) : (
            <Code source={shown} {...look} wrap="wrap" />
          )}
        </Box>
      );
    },
  );
}

function linesWithin(lines: string[]): number {
  let chars = 0;
  const end = lines.findIndex((line) => (chars += line.length + 1) > FULL_CHARS);
  return Math.min(FULL_LINES, end === -1 ? lines.length : end);
}
