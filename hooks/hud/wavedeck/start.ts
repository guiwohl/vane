import type { EngineInterface } from 'claude-code'

import type { Snap, TestRun } from './types'
import { paletteNow } from './palette'
import { FRESH, mergeSnap, readOnce, shownOf } from './reader'
import { EMPTY, getDotnet, getMain, getSnap, readDeck, setPalette, updateDotnet, updateSnap } from './store'
import { parseSnap, trendOf } from './view'

const PERIOD_MS = 3000
const READ_TIMEOUT_MS = 8000
/** A pane nobody draws needs no readings: they stop this long after its last drawing. */
const IDLE_MS = 15_000

const running = { reader: FRESH, isBusy: false, drawnAt: 0, keptFor: '' }

export const noteDrawn = (at: number) => {
  running.drawnAt = at
}

const readerOptions = (since: number | null) => (since !== null ? ['--since', String(since)] : [])

async function readComputer($: EngineInterface, root: string, at: number) {
  const { since } = await getMain($)
  const run = (command: string[]) => $.process.run([...command, ...readerOptions(since)], { timeoutMs: READ_TIMEOUT_MS })
  const reading = await readOnce(run, root, running.reader, at, parseSnap)
  running.reader = reading.reader
  const shown = shownOf(reading.outcome, running.reader.fails)
  const { usage, log } = await readDeck($)
  await updateSnap($, old => {
    const withTrend = (previous: Snap | null, fresh: Snap) => ({
      ...fresh,
      trend: trendOf(previous?.trend, fresh, usage.tokens, at, log),
    })
    return mergeSnap(old, shown, EMPTY, withTrend)
  })
}

/** The last dotnet run of this project, kept from an earlier session. */
async function restoreDotnet($: EngineInterface) {
  const project = (await getSnap($))?.place?.root ?? ''
  if (!project || project === running.keptFor) return
  running.keptFor = project
  const kept = (await $.store.get(`dotnet:${project}`)) as TestRun | undefined
  if (kept && !(await getDotnet($))) await updateDotnet($, () => kept)
}

async function tick($: EngineInterface, root: string) {
  if (running.isBusy || (await $.clock.now()) - running.drawnAt > IDLE_MS) return
  running.isBusy = true
  try {
    await followTheme($)
    await readComputer($, root, await $.clock.now())
    await restoreDotnet($)
  } finally {
    running.isBusy = false
  }
}

/** The readings of the pane, once a session has started. They wait for its first drawing: under a plain `-p` run nothing is ever drawn or read. */
export async function afterStart($: EngineInterface) {
  const root = (await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT ?? ''
  $.clock.every(PERIOD_MS, () => tick($, root))
}

/** The first drawing already stands in the theme's colours, without waiting for a reading. */
export async function followTheme($: EngineInterface) {
  await setPalette($, await paletteNow($))
}
