import type { On } from "claude-code";

import { trackAgents } from "./agents/track";
import { renderMessages } from "./messages/message-render";
import { trackTurnFlow } from "./messages/turn-flow-track";
import { explainRichChat } from "./prompt-hint";
import { renderActivity } from "./tools/activity-render";
import { trackActivity } from "./tools/activity-track";

export function registerRichChat(on: On): void {
  explainRichChat(on);
  trackAgents(on);
  trackActivity(on);
  trackTurnFlow(on);
  renderActivity(on);
  renderMessages(on);
}
