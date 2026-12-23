import type { Register } from "claude-code";

import { guardRereads } from "./guard/reread-guard";
import { requireSubagentBrief } from "./guard/subagent-gate";
import { registerHud } from "./hud/register";
import { registerPromptBox } from "./prompt-box/register";
import { registerChatKeys } from "./rich-chat/keys/register";
import { registerRichChat } from "./rich-chat/register";
import { trackSessionColor } from "./shared/color-track";
import { trackTheme } from "./shared/theme-track";

export const register: Register = (on) => {
  trackTheme(on);
  trackSessionColor(on);
  requireSubagentBrief(on);
  guardRereads(on);
  registerChatKeys(on);
  registerHud(on);
  registerRichChat(on);
  registerPromptBox(on);
};
