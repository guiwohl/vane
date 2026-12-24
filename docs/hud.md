# The three panes

| Command | Pane | From | Copied at |
| --- | --- | --- | --- |
| `/hud:wd` | Wavedeck | https://github.com/ImpGangBoss/wavedeck | v0.18.0, fd9f912 |
| `/hud:gd` | Glitchdeck | https://github.com/0hte/glitchdeck | v0.2.1, 9d837a4 |
| `/hud:rr` | Repo Radar | https://github.com/lakmadev/repo-radar | v0.1.0, ded88bb |

All three are MIT; each folder keeps its LICENSE. A command opens its pane, or closes it when it is showing. No pane opens by itself.

## The commands

A plugin's own commands cannot be called `hud:wd`: `$.command.register` refuses the colon and a plugin's `commands/` folder adds the plugin's name in front. So the names come from `~/.claude/commands/hud/*.md` and vane answers them in a `command.run` hook before their text reaches Claude. `user-commands/hud/` holds the originals.

## What was changed

- State keys start with `wd`, `gd` or `rr` and belong to `vane`. Their types are in `types/index.d.ts` as `Wd…` and `Gd…`.
- Every hook that had no matcher has one that always matches, because the engine takes one hook without a matcher per event and plugin.
- Wavedeck: Nerd Font icons, English, and light or dark from the Claude Code theme (`palette.ts`). Notifications, sounds, the status line, the advisor, Unity, Gemini, Codex logs, the options and its own command are gone.
- Wavedeck: a history chart leaves a cell without a reading blank instead of drawing a baseline.
- Wavedeck: the Log title shows only the count (`25 in 30 min`), without the small chart that spilled onto the lines below.
- Repo Radar: paths written the Windows way, with a drive letter and backslashes, land on the same tiles.
- Repo Radar: the map folds folders too narrow for a name into the `+N more` tile, and a failed call counts only when its path is in the repository.
- Glitchdeck and Repo Radar: their options, opening at start and their own commands are gone.
