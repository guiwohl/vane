import type { Snap } from './types'
import { tr } from './text'
import { en } from './text/en'

export type Ran = { exitCode: number; stdout: string; stderr: string }
/** Runs one command; rejects when the program is missing and when it takes too long. */
export type Run = (command: string[]) => Promise<Ran>
type Parse = (stdout: string) => Snap | null

export const MAX_FAILS = 3
export const AGAIN_MS = 60_000
/** The messages in English, as the tests know them; the pane says them in its own language (shownOf). */
export const NO_PYTHON = en.reader.noPython
export const LATE = en.reader.late
export const SILENT = en.reader.silent

/** The name that worked, how many readings in a row failed since, and when to look for a name again. */
type Reader = { name: string[] | null; fails: number; retryAt: number }
export const FRESH: Reader = { name: null, fails: 0, retryAt: 0 }

/** The plugin root says the platform: `hookEnv()` carries only CLAUDE_* names. */
export const isWindowsRoot = (root: string) => /^[a-z]:|^\\\\/i.test(root)

/** On Windows `python3` may be a Store stub that exits non-zero, so `python` goes first there. */
export const namesFor = (root: string): string[][] =>
  isWindowsRoot(root) ? [['python'], ['py', '-3'], ['python3']] : [['python3'], ['python'], ['py', '-3']]

type Outcome =
  | { kind: 'ok'; snap: Snap }
  | { kind: 'empty' }
  | { kind: 'crash'; message: string }
  | { kind: 'late' }
  | { kind: 'absent' }

/** `ran` is null when the run rejected: for a name that worked before, a timeout; else no program. */
export const outcomeOf = (ran: Ran | null, isKnown: boolean, parse: Parse): Outcome => {
  if (ran === null) return isKnown ? { kind: 'late' } : { kind: 'absent' }
  if (ran.exitCode === 0) {
    const snap = parse(ran.stdout)
    return snap ? { kind: 'ok', snap } : { kind: 'empty' }
  }
  // A Store stub or a launcher that finds no Python fails with no traceback; a script that crashed has one.
  if (!isKnown && !ran.stderr.includes('Traceback')) return { kind: 'absent' }
  return { kind: 'crash', message: ran.stderr.trim().split('\n').pop() || tr().reader.failed }
}

/** `-S` skips `site`: the readers need the standard library alone, and a site-packages `.pth` (pywin32's, for one) costs ms of every reading. */
export const PYTHON_FLAGS = ['-S']

const runOnce = async (run: Run, name: string[], script: string, isKnown: boolean, parse: Parse) =>
  outcomeOf(await run([...name, ...PYTHON_FLAGS, script]).catch(() => null), isKnown, parse)

type Reading = { reader: Reader; outcome: Outcome | null }

/** One reading: the reader's new state and what came of it; a null outcome while a missing Python waits out its pause. */
export async function readOnce(run: Run, root: string, state: Reader, now: number, parse: Parse): Promise<Reading> {
  const script = `${root}/hooks/hud/wavedeck/machine.py`
  if (state.name) {
    const outcome = await runOnce(run, state.name, script, true, parse)
    return { reader: { ...state, fails: outcome.kind === 'ok' ? 0 : state.fails + 1 }, outcome }
  }
  if (now < state.retryAt) return { reader: state, outcome: null }
  for (const name of namesFor(root)) {
    const outcome = await runOnce(run, name, script, false, parse)
    if (outcome.kind !== 'absent') return { reader: { name, fails: outcome.kind === 'ok' ? 0 : 1, retryAt: 0 }, outcome }
  }
  return { reader: { name: null, fails: 0, retryAt: now + AGAIN_MS }, outcome: { kind: 'absent' } }
}

export type Shown = { kind: 'snap'; snap: Snap } | { kind: 'error'; message: string } | { kind: 'keep' }

/** A failure waits for MAX_FAILS in a row before the pane says so. */
export const shownOf = (outcome: Outcome | null, fails: number): Shown => {
  if (outcome === null) return { kind: 'keep' }
  if (outcome.kind === 'ok') return { kind: 'snap', snap: outcome.snap }
  const words = tr().reader
  if (outcome.kind === 'absent') return { kind: 'error', message: words.noPython }
  if (fails < MAX_FAILS) return { kind: 'keep' }
  if (outcome.kind === 'late') return { kind: 'error', message: words.late }
  return { kind: 'error', message: outcome.kind === 'empty' ? words.silent : outcome.message }
}

/** Only a good reading adds a point to the trend; an error keeps what was read before. */
export const mergeSnap = (old: Snap | null, shown: Shown, empty: Snap, withTrend: (old: Snap | null, fresh: Snap) => Snap): Snap | null => {
  if (shown.kind === 'snap') return withTrend(old, shown.snap)
  if (shown.kind === 'error') return { ...(old ?? empty), error: shown.message }
  return old
}
