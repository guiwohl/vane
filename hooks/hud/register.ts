import type { On } from "claude-code";

import { registerGlitchdeck } from "./glitchdeck/register";
import { registerRepoRadar } from "./repo-radar/register";
import { registerWavedeck } from "./wavedeck/register";

export function registerHud(on: On): void {
  registerWavedeck(on);
  registerGlitchdeck(on);
  registerRepoRadar(on);
}
