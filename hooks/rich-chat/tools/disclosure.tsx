import type { RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import type { Ui } from "./activity-look";

export const CARD_BAR_CELLS = 1;

const CLOSED_CUE = "▸";
const OPEN_CUE = "▾";

export type Cue = { glyph: string; color: string };

type DisclosureSpec = {
  closedCue?: Cue;
  id: string;
  isOpen: boolean;
  width: number;
  children: RenderElement;
  onPress: () => void;
};

export function disclosure({ Box, Button, Text }: Ui, spec: DisclosureSpec): RenderElement {
  const { glyph, color } = cueOf(spec);
  return (
    <Button key={spec.id} plain onPress={spec.onPress}>
      <Box flexDirection="row" columnGap={1} width={spec.width - CARD_BAR_CELLS}>
        <Box flexShrink={0}>
          <Text color={color}>{glyph}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          {spec.children}
        </Box>
      </Box>
    </Button>
  );
}

function cueOf({ isOpen, closedCue }: DisclosureSpec): Cue {
  if (isOpen) return { glyph: OPEN_CUE, color: palette.muted };
  return closedCue ?? { glyph: CLOSED_CUE, color: palette.muted };
}

export function quietDisclosure(
  ui: Ui,
  spec: Omit<DisclosureSpec, "children"> & { label: string },
): RenderElement {
  const { Text } = ui;
  return disclosure(ui, {
    ...spec,
    children: (
      <Text color={palette.muted} wrap="truncate-end">
        {spec.label}
      </Text>
    ),
  });
}
