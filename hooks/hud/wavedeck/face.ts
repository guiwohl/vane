import type { Ink, Row } from './row'

/**
 * What an item says, apart from how it is written. The terminal writes `Item.row` in cells, cut to its columns; the cards of the
 * desktop app draw the `face` beside it. Both come from one builder, so a number, a colour or a word is decided once.
 * Nothing in a face is cut or padded: the surface that draws it knows the room it has.
 */
export type Face = GaugeFace | FactFace | JobFace | LogFace | AlertFace | ChecksFace | TestFace | DisksFace | IdleFace

/** The pictures the cards know by name (`iconPicture`). */
export type IconName =
  | 'context' | 'hours' | 'days' | 'cost' | 'branch' | 'git' | 'project' | 'checks' | 'tests' | 'ram' | 'cpu' | 'gpu'
  | 'vram' | 'disk' | 'alert' | 'done' | 'failed' | 'stopped' | 'running'

/** A share of something that runs out (the context, a limit) or goes up and down (a load). */
export type GaugeFace = {
  kind: 'gauge'
  icon: IconName
  name: string
  /** Whose it is, where it is not the one's the section is named after. */
  owner?: string
  /** 0 to 100, whole. */
  pct: number
  own: Ink
  /** The colour the rules of the row give it: `own`, or the colour of a warning. */
  ink: Ink
  /** How much of the window's time has passed, 0 to 100; null where there is no pace. */
  mark: number | null
  /** The window has just begun: what is used ahead of the time is no sign of anything yet. */
  isTooEarly?: boolean
  /** What stands under the number, whole: `298k / 400k`, `→ 19:10`, `as of 12:10`. */
  detail: Row
  /** `detail` and what else is worth its room: `≈51 min left → 19:40`, `→ 19:10, in 3 h`, `298k / 400k ≈40 min`. */
  whole?: Row
  /** An old reading, or a window that has ended. */
  isQuiet?: boolean
}

/** A name and its value: the branch, git, the cost, the project. */
export type FactFace = { kind: 'fact'; icon: IconName; name: string; value: Row }

export type JobFace = {
  kind: 'job'
  id: string
  name: string
  state: 'running' | 'done' | 'failed' | 'stopped'
  depth: number
  startedAt: number
  endedAt: number | null
  /** 0 where unknown. */
  contextTokens: number
  /** How full its context is, 0 to 100; null where the tool does not say how much it holds. */
  contextPct: number | null
}

export type LogFace = {
  kind: 'log'
  at: number
  /** In the pane's language. */
  who: string
  whoInk: Ink
  text: string
  state: 'step' | 'you' | 'error' | 'done'
  times: number
  /** The line above has the same minute and writer. */
  isRepeat: boolean
}

export type AlertFace = { kind: 'alert'; head: string; tail: string; isWarning: boolean }

export type ChecksFace = {
  kind: 'checks'
  name: string
  totals: { rule: number; ask: number; cleared: number; deny: number }
  /** The newest last. */
  recent: { ink: Ink; verdict: 'rule' | 'ask' | 'cleared' | 'deny' }[]
  /** What the totals say in words, what needs a look first: `asks 1`, `denied 2`, `allowed 40`. */
  words: Row[]
}

export type TestFace = { kind: 'test'; name: string; passed: number; failed: number; skipped: number; seconds: number; at: number; counts: Row[] }

export type DisksFace = { kind: 'disks'; name: string; disks: { letter: string; free: string; ink: Ink }[] }

/** The other tools that are here, but have neither a limit nor work to show. */
export type IdleFace = { kind: 'idle'; name: string; tools: Row }

/** What the main thread does, for the pill and the words beside it. */
export type StatusFace = {
  state: 'working' | 'waiting' | 'idle'
  word: string
  ink: Ink
  /** When the state began; null where it has no clock. */
  since: number | null
  /** What else the heading says, the most important first: failed calls, edits, what it waits on, how long the last turn took. */
  notes: Row[]
}

/** The heading of a section: each a piece of its own, the most important first. */
export type HeadFace = { notes: Row[] }

/** A load's history, for a picture of any size. */
export type ChartFace = {
  kind: 'chart'
  icon: IconName
  name: string
  now: number
  ink: Ink
  peak: number
  /** The readings, 0 to 100, the oldest first. */
  values: number[]
  /** How long they cover, in words. */
  span: string
  /** The GPU's heat and power. */
  notes: Row[]
}
