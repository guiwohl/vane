import { atom, memberOf, read, update } from "claude-code";
import type { EngineInterface, On, UiPressArgument } from "claude-code";

import type { ChatScript } from "../../../types";
import { fillsFor } from "../../shared/palette";
import { ENGINE_DEFAULT_GREY, accentOf } from "../../shared/session-color";
import { columnsOf, contentWidth, proseWidth } from "../layout";
import { replyView } from "../markdown/reply";
import { withPendingUnseen } from "../tools/script-ledger";
import { renderTurnEnds } from "./turn-end-render";
import { NO_FLOW } from "./turn-flow";
import { userMessage } from "./user-message";

const TYPED_BY_PERSON = new Set(["composer", "bridge", "sdk"]);
const MAX_PROMPT_CHARS = 40_000;
const MAX_REPLY_CHARS = 60_000;
const FULL_PROMPT_KEY = "full";

const themeAtom = atom({ plugin: "vane", key: "theme" } as const, "dark");
const sessionColorAtom = atom({ plugin: "vane", key: "sessionColor" } as const, "default");
const chatOpenAtom = atom({ plugin: "vane", key: "chatOpen" } as const, [] as string[]);
const chatScriptsAtom = atom({ plugin: "vane", key: "chatScripts" } as const, [] as ChatScript[]);
const chatFlowAtom = atom({ plugin: "vane", key: "chatFlow" } as const, NO_FLOW);

export function renderMessages(on: On): void {
  renderTurnEnds(on);

  on("ui.render", { component: "UserMessage" }, async ($, e, next) => {
    const { text, origin, isExpanded } = e.props;
    if (isExpanded || !TYPED_BY_PERSON.has(origin.kind) || text.length > MAX_PROMPT_CHARS)
      return next(e);
    const openPrompt = memberOf(chatOpenAtom, { requestId: e.requestId });
    const [{ fills, accent }, open] = await Promise.all([colours($), read($, openPrompt)]);
    const isFull = open.includes(FULL_PROMPT_KEY);
    return userMessage($.ui.resolve(e), text, {
      width: proseWidth(contentWidth(columnsOf(e))),
      bar: accent === ENGINE_DEFAULT_GREY ? fills.user : accent,
      fills,
      fold: {
        id: FULL_PROMPT_KEY,
        isFull,
        onPress: () => void update($, openPrompt, () => (isFull ? [] : [FULL_PROMPT_KEY])),
      },
    });
  });

  on("ui.render", { component: "AssistantMessage" }, async ($, e, next) => {
    const { text, isSummary } = e.props;
    if (text.length > MAX_REPLY_CHARS) return next(e);
    const { notes } = await read($, chatFlowAtom);
    const copy = (source: string, press: UiPressArgument) => void copyWithToast($, source, press);
    const isNote = isSummary === true || notes.includes(text.trim());
    const request = {
      text,
      voice: isNote ? ("note" as const) : ("answer" as const),
      width: contentWidth(columnsOf(e)),
      isFirstOfReply: e.props.isFirstOfReply,
      surface: e.surface,
      ...(await colours($)),
    };
    return replyView($.ui.resolve(e), request, copy) ?? next(e);
  });

  on("turn.complete", async ($, e, next) => {
    if (e.agentId !== undefined) return next(e);
    await update($, chatScriptsAtom, withPendingUnseen);
    return next(e);
  });
}

async function colours($: EngineInterface) {
  const [theme, sessionColor] = await Promise.all([read($, themeAtom), read($, sessionColorAtom)]);
  return { fills: fillsFor(theme), accent: accentOf(sessionColor) };
}

async function copyWithToast(
  $: EngineInterface,
  text: string,
  press: UiPressArgument,
): Promise<void> {
  const isCopied = await $.ui
    .copy({ text, surface: press.surface })
    .then((result) => result.isCopied)
    .catch(() => false);
  $.ui.toast(isCopied ? "Copied" : "Could not copy here");
}
