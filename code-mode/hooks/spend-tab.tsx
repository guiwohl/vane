import { atom, read } from "claude-code";
import type { On } from "claude-code";

import { PANE } from "./pane-tab";
import { isShownTab } from "./shown-tab";
import { emptySpend, splitRows } from "./spend-model";
import { spendTab } from "./spend-draw";

export const SPEND_TAB = { id: "spend", label: "Spend" };

const spendAtom = atom({ plugin: "vane-code-mode", key: "spend" } as const, emptySpend());
const sessionUsdAtom = atom(
  { plugin: "vane-code-mode", key: "sessionUsd" } as const,
  null as number | null,
);

export function registerSpendTab(on: On): void {
  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e, next) => {
    if (!isShownTab(SPEND_TAB.id)) return next(e);
    const [spend, sessionUsd] = await Promise.all([read($, spendAtom), read($, sessionUsdAtom)]);
    return spendTab($.ui.resolve(e), {
      width: e.props.bodyColumns,
      sessionUsd,
      rows: splitRows(spend, sessionUsd),
      spend,
    });
  });
}
