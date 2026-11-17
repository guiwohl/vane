This repository holds two plugins, each a complete project of its own:

- `classic/` is the plugin `vane`.
- `code-mode/` is the plugin `vane-code-mode`, for sessions running Claude Code's experimental Code Mode. Claude Code turns Code Mode off for any plugin that registers `tool.call`, `tool.check`, `tool.judge`, `tool.run`, `agent.call`, `agent.spawn` or a classic tool-use or permission hook, so this plugin never does. It tracks tool calls from `turn.step` and the session transcript instead, and it has no doctrine gate and no reread guard. `tests/code-mode-gate.test.ts` enforces this.

Every path, command and skill in the project rules below runs inside one of the two folders. A change that applies to both lands in both.

@../classic/AGENTS.md
