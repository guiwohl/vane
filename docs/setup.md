# Setup

## Pane commands

`/hud:wd`, `/hud:gd` and `/hud:rr` need their files in place. From the checkout:

```
mkdir -p ~/.claude/commands/hud && cp user-commands/hud/*.md ~/.claude/commands/hud/
```

## Clicks

Clicking lines in the chat needs `"tui": "fullscreen"` in `~/.claude/settings.json`. There, `ctrl+x t` opens and closes the details of the latest tool row, and `ctrl+x u` goes up to your previous message.

## Status line

In `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node ~/.claude/mods/vane/statusline/statusline.mjs"
  }
}
```
