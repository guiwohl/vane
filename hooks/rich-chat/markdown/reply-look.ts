import { memo } from "../../shared/memo";
import type { Accent } from "../../shared/pane-kit";
import { palette } from "../../shared/palette";
import { themeFills } from "../../shared/palette";
import type { Fills } from "../../shared/palette";
import { ENGINE_DEFAULT_GREY } from "../../shared/session-color";

export type ReplyLook = {
  accent: string;
  strong: string;
  text: string;
  prose: string | undefined;
  onBand: string | undefined;
  muted: string;
  rule: string;
  code: string;
  link: string;
  alert: Record<"note" | "tip" | "important" | "warning" | "caution", string>;
  hues: readonly string[];
  band: string;
  body: string;
  added: string;
  removed: string;
  addedBand: string;
  removedBand: string;
};

const LOOK_CACHE_LIMIT = 16;

const looks = memo<ReplyLook>(LOOK_CACHE_LIMIT);

export type Voice = "answer" | "note";

export function replyLook(accent: Accent, fills: Fills = themeFills): ReplyLook {
  const chosen = accent ?? ENGINE_DEFAULT_GREY;
  return looks(`${chosen}|${fills.source}`, () => buildLook(chosen, fills));
}

export function voicedLook(look: ReplyLook, voice: Voice): ReplyLook {
  if (voice === "answer") return look;
  const { muted } = look;
  return { ...look, accent: muted, strong: muted, prose: muted, code: muted, link: muted };
}

function buildLook(chosen: string, fills: Fills): ReplyLook {
  const isUnchosen = chosen === ENGINE_DEFAULT_GREY;
  return {
    accent: isUnchosen ? palette.muted : chosen,
    strong: isUnchosen ? palette.userText : chosen,
    text: palette.text,
    prose: fills.prose,
    onBand: fills.onBand,
    muted: palette.muted,
    rule: palette.rule,
    code: fills.code,
    link: fills.identifier,
    alert: {
      note: palette.note,
      tip: fills.ok,
      important: fills.keyword,
      warning: fills.alert,
      caution: fills.failed,
    },
    hues: fills.hues,
    band: fills.userBand,
    body: fills.panel,
    added: fills.ok,
    removed: fills.failed,
    addedBand: fills.addedBand,
    removedBand: fills.removedBand,
  };
}
