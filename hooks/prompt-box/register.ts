import type { On } from "claude-code";

import { highlightDraft } from "./draft-marks";
import { quietHints } from "./quiet-hints";

export function registerPromptBox(on: On): void {
  highlightDraft(on);
  quietHints(on);
}
