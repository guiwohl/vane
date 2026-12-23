import type { ElementTable, RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import { inlineElements, withStyle } from "./inline-draw";
import type { ListBlock, ListItem } from "./markdown";
import { runsOf } from "./markdown";
import type { ReplyLook } from "./reply-look";

const DEPTH_INDENT = 2;

export function listView(
  ui: ElementTable,
  block: ListBlock,
  look: ReplyLook,
  width: number,
  key: string,
): RenderElement {
  const { Box, Text } = ui;
  return (
    <Box key={key} flexDirection="column" width={width}>
      {block.items.map((item, i) => {
        const isDone = item.task === "done";
        const runs = isDone ? withStyle(item.inline, { strike: true }) : runsOf(item.inline);
        return (
          <Box key={`${key}.${i}`} flexDirection="row" paddingLeft={item.depth * DEPTH_INDENT}>
            <Box flexShrink={0}>
              <Text>{markerView(ui, item, look)}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>
              <Text color={look.prose}>
                {inlineElements(ui, runs, look, look.prose, `${key}.${i}`)}
              </Text>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

function markerView({ Text }: ElementTable, item: ListItem, look: ReplyLook): RenderElement[] {
  if (item.task === "open")
    return [
      <Text key="m" color={look.muted}>
        {"[ ] "}
      </Text>,
    ];
  if (item.task === "done")
    return [
      <Text key="a" color={look.muted}>
        {"["}
      </Text>,
      <Text key="b" color={palette.ok}>
        {"✓"}
      </Text>,
      <Text key="c" color={look.muted}>
        {"] "}
      </Text>,
    ];
  return [
    <Text key="m" color={look.accent}>
      {item.ordered ? `${item.marker} ` : `${bulletOf(item.depth)} `}
    </Text>,
  ];
}

function bulletOf(depth: number): string {
  if (depth === 0) return "•";
  return depth === 1 ? "◦" : "▪";
}
