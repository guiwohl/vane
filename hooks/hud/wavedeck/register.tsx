import type { EngineInterface, On } from 'claude-code'

import { BOXED_BUTTONS } from './cards/boxed'
import { collect } from './collect'
import { faultKey } from './core'
import { tr } from './text'
import { openPane, paint, PANE } from './pane'
import type { Env } from './pane'
import { followTheme, noteDrawn } from './start'
import { getSnap, updateDotnet, updateOpen } from './store'
import { dotnetRun } from './view'

const COMMAND = 'hud:wd'
const ANY = /./

const toggle = ($: EngineInterface, row: string) => updateOpen($, open => ({ row: open.row === row ? null : row }))

/** The same lines may stand both in the result and in its text, so only the longest piece is read. */
async function keepDotnetRun($: EngineInterface, ran: { result?: unknown; text?: unknown }) {
  const fields = [...Object.values((ran.result ?? {}) as Record<string, unknown>), ran.text]
  const pieces = fields.filter((value): value is string => typeof value === 'string' && value.includes('Passed:'))
  const longest = pieces.sort((a, b) => b.length - a.length)[0] ?? ''
  const run = dotnetRun(longest, await $.clock.now())
  if (!run) return
  await updateDotnet($, () => run)
  const project = (await getSnap($))?.place?.root
  if (project) await $.store.set(`dotnet:${project}`, run)
}

export function registerWavedeck(on: On): void {
  const faulted = new Set<string>()

  collect(on)

  on('command.run', { command: COMMAND }, async $ => {
    if ((await $.ui.panes()).some(pane => pane.id === PANE && pane.isShown)) {
      await $.ui.close({ id: PANE })
      return {}
    }
    await followTheme($)
    const opened = await openPane($)
    return opened.isPlaced ? {} : { text: tr().commands.notShown(opened.reason) }
  })

  // The API types are written per system, and only those of Windows know PowerShell.
  on('tool.call', { tool: ['Bash', 'PowerShell' as 'Bash'] }, async ($, e, next) => {
    const ran = await next(e)
    const command = String((e as { command?: unknown }).command ?? '')
    if (/\bdotnet\b[^|;&]*\btest\b/.test(command)) {
      try {
        await keepDotnetRun($, ran as { result?: unknown; text?: unknown })
      } catch {
        // The command has run: a result that can't be kept must not look like a failed command.
      }
    }
    return ran
  })

  // A press on a moving part, which no button can hold.
  on('ui.message', { requestId: PANE }, async ($, e, next) => {
    const data = e.data as { row?: unknown } | null
    if (typeof data?.row === 'string' && data.row) await toggle($, data.row)
    return next(e)
  })

  on('ui.fault', { requestId: PANE }, async ($, e, next) => {
    const key = faultKey(e.surface, e.module)
    if (!faulted.has(key)) {
      faulted.add(key)
      $.ui.log(`wavedeck: ${e.module} faulted on ${e.surface} (${e.phase}: ${e.reason}); drawing it without motion`)
      $.ui.invalidate('ui.render')
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    try {
      noteDrawn(await $.clock.now())
      const env: Env = { isStill: false, faulted, press: row => toggle($, row) }
      try {
        return await paint($, e, els, env)
      } catch (error) {
        // Claude Code before 2.1.352 takes no Box inside a Button: there a row's name alone is the button, and the cards draw whole.
        const reason = error instanceof Error ? error.message : String(error)
        if (e.surface !== 'desktop' || !/not <Box>/.test(reason) || faulted.has(BOXED_BUTTONS)) throw error
        faulted.add(BOXED_BUTTONS)
        $.ui.log('wavedeck: only the name of a row is its button: this Claude Code takes no Box inside a Button')
        return await paint($, e, els, env)
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      $.ui.log(`wavedeck: drawing failed: ${reason}`)
      const { Text } = els
      return <Text color="warning">{tr().commands.couldNotDraw(reason)}</Text>
    }
  })
}
