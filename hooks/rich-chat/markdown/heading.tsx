import type { ElementTable, RenderElement } from "claude-code";

import { inlineElements } from "./inline-draw";
import type { HeadingBlock } from "./markdown";
import { runsOf } from "./markdown";
import type { ReplyLook } from "./reply-look";

const LAST_SECTION_LEVEL = 2;
const LAST_STRONG_LEVEL = 3;
const SECTION_GAP = 1;

export type BlockSpot = "opening" | "following";

type HeadingSpec = {
  key: string;
  block: HeadingBlock;
  look: ReplyLook;
  width: number;
  spot: BlockSpot;
};

export function headingView(
  ui: ElementTable,
  { key, block, look, width, spot }: HeadingSpec,
): RenderElement {
  const { Box, Text } = ui;
  const { level, inline } = block;
  const color = level <= LAST_STRONG_LEVEL ? look.strong : look.prose;
  const opensSection = level <= LAST_SECTION_LEVEL && spot === "following";
  return (
    <Box key={key} width={width} marginTop={opensSection ? SECTION_GAP : 0}>
      <Text weight="bold" color={color}>
        {inlineElements(ui, runsOf(inline), look, color, key)}
      </Text>
    </Box>
  );
}
