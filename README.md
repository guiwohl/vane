# vane

A Claude Code mod: a calm rich chat, three side panes, a native status line script and a brief check for subagents. It works the same with and without Code Mode. Colours follow your `/color` and `/theme`.

A personal fork of [markneonin/paneline](https://github.com/markneonin/paneline) (MIT, Copyright (c) 2026 Mark). The panes are trimmed copies of [Wavedeck](https://github.com/ImpGangBoss/wavedeck), [Glitchdeck](https://github.com/0hte/glitchdeck) and [Repo Radar](https://github.com/lakmadev/repo-radar) (all MIT).

## Installing

```
/plugin install vane --marketplace guiwohl/vane
```

Or keep an editable checkout:

```
git clone https://github.com/guiwohl/vane.git ~/.claude/mods/vane
~/.claude/mods/vane/install.sh install
```

## What it does

- **Chat**: tool calls grouped into one line that opens in place, side-by-side diffs, tables, alerts, code with copy, Mermaid diagrams and charts, and the time each turn finished.
- **Panes**: `/hud:wd` (Wavedeck: context, limits, agents, git, computer), `/hud:gd` (Glitchdeck: what Claude is doing, processes, prompts), `/hud:rr` (Repo Radar: a live map of the repository). Run one again to close it.
  The commands need their files in place: `mkdir -p ~/.claude/commands/hud && cp user-commands/hud/*.md ~/.claude/commands/hud/`
- **Subagent check**: the Agent tool is refused without a descriptive name and a complete brief. The refusal lists every problem and returns a corrected call.
- **Rereads**: a `Read` that would return content Claude already has is replaced by a short note. Asking again returns the full text.
- **Prompt**: one short section tells Claude how to use tables, alerts, code blocks and Mermaid. Nothing else is injected.

Clicking lines in the chat needs Claude Code's fullscreen mode (`"tui": "fullscreen"`). There, `ctrl+x t` opens and closes the details of the latest tool row, and `ctrl+x u` goes up to your previous message.

## Status line

Context, model with effort, and usage with time to reset. In `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node ~/.claude/mods/vane/statusline/statusline.mjs"
  }
}
```

## License

[MIT](LICENSE) (c) 2026 Mark, (c) 2026 Guilherme Wohl. The Mermaid renderer in `hooks/vendor/` is a build of [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid) (MIT); see [THIRD_PARTY_NOTICES.md](hooks/vendor/THIRD_PARTY_NOTICES.md).
