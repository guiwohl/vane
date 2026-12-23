import type { ElementTable, RenderElement } from "claude-code";

import { inlineElements } from "./inline-draw";
import type { AlertBlock, AlertLevel } from "./markdown";
import { runsOf } from "./markdown";
import type { ReplyLook } from "./reply-look";

const LEVEL_NAMES: Record<AlertLevel, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

export const ALERT_FRAME_CELLS = 4;

type AlertSpec = {
  key: string;
  block: AlertBlock;
  look: ReplyLook;
  width: number;
  body: RenderElement[];
};

export function alertView(
  ui: ElementTable,
  { key, block, look, width, body }: AlertSpec,
): RenderElement {
  const { Box, Text } = ui;
  const color = look.alert[block.level];
  const hasTitle = block.title.length > 0;
  return (
    <Box
      key={key}
      flexDirection="column"
      borderStyle="round"
      borderColor={color}
      paddingX={1}
      width={width}
    >
      <Text color={look.prose}>
        <Text weight="bold" color={color}>
          {LEVEL_NAMES[block.level]}
        </Text>
        {hasTitle ? "  " : ""}
        {inlineElements(ui, runsOf(block.title), look, look.prose, `${key}.t`)}
      </Text>
      <Box flexDirection="column" rowGap={1}>
        {body}
      </Box>
    </Box>
  );
}
