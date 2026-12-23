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

```mermaid
flowchart LR
  you([You]) <--> claude[Claude Code]
  claude --> vane{{vane}}
  vane --> chat["<b>Chat</b><br/>tables, diffs, diagrams"]
  vane --> panes["<b>Side panes</b><br/>session, activity, repository"]
  vane --> guard["<b>Guards</b><br/>clear subagent briefs, no repeated reads"]
```

<div align="center">

[Setup](docs/setup.md) &nbsp;·&nbsp; [MIT](LICENSE)

<sub>Built on [paneline](https://github.com/markneonin/paneline), [Wavedeck](https://github.com/ImpGangBoss/wavedeck), [Glitchdeck](https://github.com/0hte/glitchdeck), [Repo Radar](https://github.com/lakmadev/repo-radar) and [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid)</sub>

</div>
