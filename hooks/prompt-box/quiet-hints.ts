import type { On } from "claude-code";

const CYCLE_HINT = "(shift+tab to cycle)";
const PART_SEPARATOR = " · ";

export function quietHints(on: On): void {
  on("ui.render", { component: "PromptHint" }, ($, e, next) => {
    const { hint } = e.props;
    if (e.surface !== "terminal" || !hint.includes(CYCLE_HINT)) return next(e);
    const parts = hint.split(PART_SEPARATOR).filter((part) => part !== CYCLE_HINT);
    return next({ ...e, props: { ...e.props, hint: parts.join(PART_SEPARATOR) } });
  });

  on("ui.render", { component: "Placeholder" }, (_$, e, next) =>
    next({ ...e, props: { ...e.props, text: "" } }),
  );
}
