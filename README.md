<div align="center">

<img src="docs/icon.svg" width="200" alt="">

<h1>vane</h1>

A calm rich chat and three side panes for Claude Code.

`/hud:wd` session &nbsp;·&nbsp; `/hud:gd` activity &nbsp;·&nbsp; `/hud:rr` repository map

</div>

```
git clone https://github.com/guiwohl/vane.git ~/.claude/mods/vane
~/.claude/mods/vane/install.sh install
```

On Windows, in PowerShell:

```powershell
git clone https://github.com/guiwohl/vane.git "$HOME\.claude\mods\vane"
powershell -ExecutionPolicy Bypass -File "$HOME\.claude\mods\vane\install.ps1" install
```

```mermaid
flowchart TD
  you([You]) <--> claude[Claude Code]
  claude --> vane([vane])
  vane --> chat["<b>Chat</b><br/>easier to read"]
  vane --> panes["<b>Side panes</b><br/>what is going on"]
  vane --> guard["<b>Guards</b><br/>less waste"]
```

<div align="center">

[Setup](docs/setup.md) &nbsp;·&nbsp; [MIT](LICENSE)

<sub>Built on [paneline](https://github.com/markneonin/paneline), [Wavedeck](https://github.com/ImpGangBoss/wavedeck), [Glitchdeck](https://github.com/0hte/glitchdeck), [Repo Radar](https://github.com/lakmadev/repo-radar) and [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid)</sub>

</div>
