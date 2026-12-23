import type { ElementTable, RenderElement } from "claude-code";

import { wrapRuns } from "../../shared/text-width";
import { inlineElements, withStyle } from "./inline-draw";
import type { QuoteBlock, Run } from "./markdown";
import type { ReplyLook } from "./reply-look";

const QUOTE_BAR = "│ ";

export function quoteView(
  ui: ElementTable,
  block: QuoteBlock,
  look: ReplyLook,
  width: number,
  key: string,
): RenderElement {
  const { Box, Text } = ui;
  const rows = block.lines.flatMap((line) => {
    const wrapped = wrapRuns(withStyle(line, {}), width - QUOTE_BAR.length);
    return wrapped.length === 0 ? [[]] : wrapped;
  });
  return (
    <Box key={key} flexDirection="column" width={width}>
      {rows.map((row, i) => (
        <Text key={`${key}.${i}`} color={look.prose}>
          <Text color={look.accent}>{QUOTE_BAR}</Text>
          {inlineElements(ui, italicised(row), look, look.prose, `${key}.${i}`)}
        </Text>
      ))}
    </Box>
  );
}

function italicised(runs: Run[]): Run[] {
  return runs.map((run) => ({ text: run.text, style: { ...run.style, emphasis: true } }));
}
