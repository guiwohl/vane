import type { RenderElement } from "claude-code";

import { palette } from "../../shared/palette";
import type { Fills } from "../../shared/palette";
import type { Ui } from "./activity-look";
import { isOneSided, sideBySideRows, unifiedRows } from "./diff-rows";
import type { DiffLine } from "./diff-rows";
import type { Hunk } from "./file-changes";
import { foldedBlock } from "./folded-block";
import type { Fold } from "./folded-block";

const SIDE_BY_SIDE_COLUMNS = 90;
const FOLDED_ROWS = 40;
const FULL_ROWS = 400;
const DIVIDER = "│";
const DIVIDER_CELLS = 3;
const SIGN_CELLS = 3;
const SIDES = 2;
const GAP_MARK = "⋯";

type DiffPlace = { digits: number; width: number; fills: Fills };

export function diffView(
  ui: Ui,
  hunks: Hunk[],
  view: { width: number; columns: number; fills: Fills; fold: Fold },
): RenderElement {
  const { width, columns, fills, fold } = view;
  const place = { digits: numberDigits(hunks), width, fills };
  const isSplit = columns >= SIDE_BY_SIDE_COLUMNS && !isOneSided(hunks);
  const rows = isSplit
    ? sideBySideRows(hunks).map(
        (row) => () =>
          row.kind === "gap" ? gapMark(ui, place.digits) : splitRow(ui, row.left, row.right, place),
      )
    : unifiedRows(hunks).map(
        (line) => () => (line === null ? gapMark(ui, place.digits) : lineCell(ui, line, place)),
      );
  return foldedBlock(
    ui,
    { width, fold, total: rows.length, foldedTo: FOLDED_ROWS, fullTo: FULL_ROWS },
    (count) =>
      column(
        ui,
        rows.slice(0, count).map((draw) => draw()),
      ),
  );
}

function column({ Box }: Ui, rows: RenderElement[]): RenderElement {
  return <Box flexDirection="column">{rows}</Box>;
}

function splitRow(
  ui: Ui,
  left: DiffLine | null,
  right: DiffLine | null,
  place: DiffPlace,
): RenderElement {
  const { Box, Text } = ui;
  const half = { ...place, width: Math.floor((place.width - DIVIDER_CELLS) / SIDES) };
  return (
    <Box flexDirection="row" columnGap={1}>
      {lineCell(ui, left, half)}
      <Box width={1} flexShrink={0}>
        <Text color={palette.rule}>{DIVIDER}</Text>
      </Box>
      {lineCell(ui, right, half)}
    </Box>
  );
}

function lineCell(ui: Ui, line: DiffLine | null, place: DiffPlace): RenderElement {
  const { Box, Text } = ui;
  const { digits, width, fills } = place;
  if (line === null) return <Box width={width} flexShrink={0} />;
  const band = bandOf(line, fills);
  const ink = band === undefined ? fills.prose : (fills.onBand ?? fills.prose);
  const gutter = digits + SIGN_CELLS;
  return (
    <Box flexDirection="row" width={width} flexShrink={0} backgroundColor={band}>
      <Box width={gutter} flexShrink={0}>
        <Text color={band === undefined ? palette.muted : ink} backgroundColor={band}>
          {`${String(line.number).padStart(digits)} ${line.sign} `}
        </Text>
      </Box>
      <Box width={width - gutter} flexShrink={0}>
        <Text color={ink} backgroundColor={band} wrap="wrap">
          {line.text}
        </Text>
      </Box>
    </Box>
  );
}

function bandOf({ sign }: DiffLine, fills: Fills): string | undefined {
  if (sign === "+") return fills.addedBand;
  return sign === "−" ? fills.removedBand : undefined;
}

function gapMark({ Text }: Ui, digits: number): RenderElement {
  return <Text color={palette.muted}>{GAP_MARK.padStart(digits)}</Text>;
}

function numberDigits(hunks: Hunk[]): number {
  const last = Math.max(
    1,
    ...hunks.map((hunk) => Math.max(hunk.oldStart, hunk.newStart) + hunk.lines.length),
  );
  return String(last).length;
}
