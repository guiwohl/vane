# Engine limits

The plugin loader and the validator (`claude plugin validate .`) refuse some code that TypeScript accepts. Each limit below was checked against the validator or the engine types in `.claude-plugin/types/claude-code/index.d.ts`.

## Atoms are declared in each file that uses them

`read`, `update` and `memberOf` need a source the scan can read: a reference with string literals for plugin and key, or an `atom(...)` written in the same file. An atom exported from another file fails:

```
the state library's read takes a source the scan can read: ... written there or in a const of this file
```

So every file that touches a key declares its own `atom({ plugin: "vane", key: "usage" } as const, initial)`. Repeat the line. The key and the type come from `types/index.d.ts`.

## `$` crosses files only into a `function` declaration

An imported helper may take `$` when it is written `export async function f($: EngineInterface)`. An arrow function kept in a `const` is refused:

```
$ is passed to "f", a name bound to a function expression, outside the hook's own file
```

## One unmatched hook per event

A second `on("<event>", hook)` without a matcher for the same event is refused: `on("session.measure") is registered twice without a matcher`. Give the extra hook a matcher:

- `on("session.measure", { changed: ["cost"] }, hook)` for one kind of change.
- `on("tool.call", { tool: "Bash" }, hook)` for one tool.
- `on("tool.call", { tool: ANY }, hook)` with `const ANY = /./` for every call. A regular expression sees an absent value as the text `undefined`, so `ANY` matches that too.

## `types/index.d.ts` must be self-contained

The file named by `types` in `plugin.json` may not use `import`, `export ... from`, `require` or `reference`. The validator says: `import reaches outside the file; the contract must be self-contained`. Write shapes inline, even when they repeat a type from `hooks/`. Keep both copies in step by hand.

## Hot reload runs `session.start` again

When a file of the plugin changes while a session runs, the engine reloads the changed modules and fires `session.start` again for them. Hooks on `session.start` must be safe to run twice. Do not put one-time work there.

## Other facts from the types

- Hooks modules run without DOM or Node. No `require`, no `import()`. Every imported file must be named `.ts`, `.tsx`, `.js`, `.mjs` or similar.
- Elements (`Box`, `Text`, `Button`) are not globals. Get them from `$.ui.resolve(e)`.
- Tests run under `claude plugin test .` in the same kind of environment: no file system, no network.
