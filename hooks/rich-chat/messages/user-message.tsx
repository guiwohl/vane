import type { ElementTable, RenderElement } from "claude-code";

import type { Fills } from "../../shared/palette";
import { wrapPlain } from "../../shared/text-width";
import { TEXT_COLUMN } from "../layout";
import { foldedBlock } from "../tools/folded-block";
import type { Fold } from "../tools/folded-block";
import { printable } from "../tools/printable";

const BAR = "▎";
const BAR_CELLS = 2;
const FOLDED_LINES = 24;
const FULL_LINES = 1000;
const PASTED_TAG = /<\\?\/?pasted_content\b[^>]*>/g;

type UserMessageLook = { width: number; bar: string; fills: Fills; fold: Fold };

export function userMessage(
  ui: ElementTable,
  text: string,
  { width, bar, fills, fold }: UserMessageLook,
): RenderElement {
  const { Box, Text } = ui;
  const lines = wrapPlain(printable(text.replace(PASTED_TAG, "")).trim(), width - BAR_CELLS);
  const size = { width, fold, total: lines.length, foldedTo: FOLDED_LINES, fullTo: FULL_LINES };
  return (
    <Box marginTop={1} marginLeft={TEXT_COLUMN} width={width}>
      {foldedBlock(ui, size, (count) => (
        <Box flexDirection="column">
          {lines.slice(0, count).map((line) => (
            <Text wrap="truncate-end">
              <Text color={bar}>{`${BAR} `}</Text>
              <Text color={fills.prose}>{line}</Text>
            </Text>
          ))}
        </Box>
      ))}
    </Box>
  );
}
