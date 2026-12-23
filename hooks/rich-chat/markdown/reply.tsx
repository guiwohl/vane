import type { ElementTable, RenderElement } from "claude-code";

import { memo } from "../../shared/memo";
import type { Accent } from "../../shared/pane-kit";
import type { Fills } from "../../shared/palette";
import { TEXT_COLUMN, proseWidth } from "../layout";
import { ALERT_FRAME_CELLS, alertView } from "./alert";
import type { Copy } from "./code-block";
import { codeView } from "./code-block";
import { headingView } from "./heading";
import type { BlockSpot } from "./heading";
import { inlineElements } from "./inline-draw";
import { listView } from "./list";
import type { AlertBlock, Block } from "./markdown";
import { parse, runsOf } from "./markdown";
import { quoteView } from "./quote";
import { replyLook, voicedLook } from "./reply-look";
import type { ReplyLook, Voice } from "./reply-look";
import { tableView } from "./table-draw";

type ReplyRequest = {
  text: string;
  voice: Voice;
  width: number;
  isFirstOfReply: boolean;
  surface: string;
  accent: Accent;
  fills: Fills;
};

type BlockPlace = {
  look: ReplyLook;
  width: number;
  copy: Copy;
  key: string;
  spot: BlockSpot;
};

const WIDE_BLOCKS = new Set<Block["kind"]>(["table", "code"]);

const REPLY_CACHE_LIMIT = 40;
const BLOCK_CACHE_LIMIT = 400;

const replyCache = memo<RenderElement | null>(REPLY_CACHE_LIMIT);
const blockCache = memo<RenderElement>(BLOCK_CACHE_LIMIT);

export function replyView(
  ui: ElementTable,
  request: ReplyRequest,
  copy: Copy,
): RenderElement | null {
  const key = `${request.text}|${settingsKey(request)}`;
  return replyCache(key, () => buildReply(ui, request, copy));
}

function settingsKey({ voice, width, surface, accent, fills }: ReplyRequest): string {
  return `${voice}|${width}|${surface}|${accent}|${fills.source}`;
}

function buildReply(ui: ElementTable, request: ReplyRequest, copy: Copy): RenderElement | null {
  const blocks = parse(request.text);
  if (blocks.length === 0) return null;
  const { Box } = ui;
  const { voice, width, accent, fills } = request;
  const look = voicedLook(replyLook(accent, fills), voice);
  const settings = settingsKey(request);
  return (
    <Box flexDirection="column" rowGap={1} marginTop={1} marginLeft={TEXT_COLUMN} width={width}>
      {blocks.map((block, b) =>
        blockCache(`${block.raw}|${settings}|b${b}`, () =>
          blockView(ui, block, { look, width, copy, key: `b${b}`, spot: spotOf(b) }),
        ),
      )}
    </Box>
  );
}

function spotOf(index: number): BlockSpot {
  return index === 0 ? "opening" : "following";
}

function blockView(ui: ElementTable, block: Block, place: BlockPlace): RenderElement {
  const { Box, Text } = ui;
  const { look, width, copy, key, spot } = place;
  const readable = proseWidth(width);
  switch (block.kind) {
    case "heading":
      return headingView(ui, { key, block, look, width: readable, spot });
    case "paragraph":
      return (
        <Box key={key} width={readable}>
          <Text color={look.prose}>
            {inlineElements(ui, runsOf(block.inline), look, look.prose, key)}
          </Text>
        </Box>
      );
    case "list":
      return listView(ui, block, look, readable, key);
    case "table":
      return tableView(ui, block, look, width, key);
    case "code":
      return codeView(ui, { key, block, look, width, copy });
    case "alert":
      return alert(ui, block, place);
    case "quote":
      return quoteView(ui, block, look, readable, key);
    case "rule":
      return (
        <Text key={key} color={look.rule}>
          {"─".repeat(readable)}
        </Text>
      );
  }
}

function alert(ui: ElementTable, block: AlertBlock, place: BlockPlace): RenderElement {
  const { look, key } = place;
  const holdsWideBlock = block.body.some(({ kind }) => WIDE_BLOCKS.has(kind));
  const width = holdsWideBlock ? place.width : proseWidth(place.width);
  const body = block.body.map((inner, i) =>
    blockView(ui, inner, {
      ...place,
      width: width - ALERT_FRAME_CELLS,
      key: `${key}.${i}`,
      spot: spotOf(i),
    }),
  );
  return alertView(ui, { key, block, look, width, body });
}
