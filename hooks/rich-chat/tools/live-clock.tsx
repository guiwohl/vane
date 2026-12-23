import type { ClientModule } from "claude-code";

import { MS_PER_SECOND, formatSeconds } from "../../shared/format";
import { palette } from "../../shared/palette";

const LiveClock: ClientModule<{ startedAt: number }, number> = ({ startedAt }, surface) => {
  const { Box, Text } = surface.elements;
  if (surface.state === undefined) {
    surface.setState(Date.now());
    surface.every(MS_PER_SECOND, () => surface.setState(Date.now()));
  }
  const elapsedMs = Math.max(0, (surface.state ?? Date.now()) - startedAt);
  return (
    <Box justifyContent="flex-end" width="100%">
      <Text tabular color={palette.muted}>
        {formatSeconds(Math.floor(elapsedMs / MS_PER_SECOND))}
      </Text>
    </Box>
  );
};

export default LiveClock;
