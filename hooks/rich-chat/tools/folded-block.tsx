import type { RenderElement } from "claude-code";

import { plural } from "../../shared/pane-kit";
import { palette } from "../../shared/palette";
import type { Ui } from "./activity-look";
import { quietDisclosure } from "./disclosure";

export type Fold = { id: string; isFull: boolean; onPress: () => void };

type FoldSpec = { width: number; fold: Fold; total: number; foldedTo: number; fullTo: number };

export function foldedBlock(
  ui: Ui,
  { width, fold, total, foldedTo, fullTo }: FoldSpec,
  draw: (count: number) => RenderElement,
): RenderElement {
  const { Box, Text } = ui;
  if (total <= foldedTo) return draw(total);
  const hidden = total - fullTo;
  return (
    <Box flexDirection="column">
      {draw(fold.isFull ? Math.min(total, fullTo) : foldedTo)}
      {fold.isFull && hidden > 0 ? (
        <Text
          color={palette.muted}
        >{`… ${hidden} more ${plural("line", hidden)}, ctrl+o shows them`}</Text>
      ) : null}
      {quietDisclosure(ui, {
        id: fold.id,
        isOpen: fold.isFull,
        width,
        label: fold.isFull ? "Show fewer lines" : `+${total - foldedTo} lines`,
        onPress: fold.onPress,
      })}
    </Box>
  );
}
