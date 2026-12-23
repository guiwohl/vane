# vane

One Claude Code plugin that behaves the same with and without Code Mode. TypeScript hooks, hot reloaded by the engine.

## Where things live

- `hooks/rich-chat/`: everything that changes how the chat looks.
  - `prompt-hint.ts`: what Claude is told about tables, alerts, code and Mermaid.
  - `layout.ts`: column widths and gutters.
  - `messages/`: user messages, turn end line.
  - `tools/`: tool activity, call details, side-by-side diffs.
  - `markdown/`: prose, tables, alerts, code blocks with copy.
  - `diagrams/`: Mermaid diagrams and charts.
  - `agents/`: what each subagent is doing, for its row in the chat.
- `hooks/hud/`: the three panes behind `/hud:wd`, `/hud:gd` and `/hud:rr`. Each folder is a trimmed copy of another mod and keeps that mod's style; ESLint and Prettier skip them. Read `docs/hud.md` before changing one.
- `user-commands/hud/`: the command files, copied to `~/.claude/commands/hud/`.
- `hooks/prompt-box/`: highlighting while typing and the hint line. Do not float text over the box borders: the engine draws the session name there and the agent list moves the footer.
- `hooks/guard/`: the subagent brief check and the unchanged reread notice.
- `hooks/shared/`: palette, theme, text width and other helpers used by more than one area.
- `statusline/statusline.mjs`: a script for Claude Code's own `statusLine` setting.
- `types/index.d.ts`: every `$.state` key.

## Rules

- No comments. Use `type`, not `interface`. Name every number.
- Colours are theme keys from `hooks/shared/palette.ts`, never hex.
- Read `docs/engine-limits.md` before adding a hook or splitting a file: declare each atom in the file that uses it, pass `$` across files only to a `function` declaration, give every extra hook on one event a matcher.
- Code Mode: `tool.call` fires for each call a script makes, under that tool's own name. Only a matcher that spells `{ tool: "REPL" }` hears the script itself.
- Gate: `npm run check` and `claude plugin validate .`.
