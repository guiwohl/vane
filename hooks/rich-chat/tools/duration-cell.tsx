import type { RenderElement } from "claude-code";

import { formatDuration } from "../../shared/format";
import { palette } from "../../shared/palette";
import type { Ui } from "./activity-look";

export const DURATION_CELLS = 8;

export type Elapsed = { kind: "live"; startedAt: number } | { kind: "took"; ms: number } | null;

export function durationCell(ui: Ui, id: string, elapsed: Elapsed): RenderElement {
  const { Box } = ui;
  return (
    <Box width={DURATION_CELLS} flexShrink={0} justifyContent="flex-end">
      {elapsedView(ui, id, elapsed)}
    </Box>
  );
}

function elapsedView(ui: Ui, id: string, elapsed: Elapsed): RenderElement | null {
  const { Text } = ui;
  if (elapsed === null) return null;
  if (elapsed.kind === "took")
    return <Text color={palette.muted}>{formatDuration(elapsed.ms)}</Text>;
  if (!("Client" in ui)) return null;
  const { Client } = ui;
  return (
    <Client
      key={`clock:${id}`}
      module="./live-clock.tsx"
      props={{ startedAt: elapsed.startedAt }}
      width={DURATION_CELLS}
      height={1}
    />
  );
}
