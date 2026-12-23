# Setup

## Pane commands

`/hud:wd`, `/hud:gd` and `/hud:rr` need their files in place. From the checkout:

```
mkdir -p ~/.claude/commands/hud && cp user-commands/hud/*.md ~/.claude/commands/hud/
```

On Windows, in PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\commands\hud" | Out-Null
Copy-Item user-commands\hud\*.md "$HOME\.claude\commands\hud"
```

Wavedeck reads the computer and git with Python 3. Windows does not come with it: without it the pane opens and says so.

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

On Windows write the whole path, with forward slashes and in quotes, as PowerShell does not expand `~` there:

```json
"command": "node \"C:/Users/you/.claude/mods/vane/statusline/statusline.mjs\""
```
