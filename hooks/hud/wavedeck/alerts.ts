import type { OutsideLimit, Snap, TestRun } from './types'
import type { Deck } from './deck'
import { TEXT, ICON, COLORS } from './look'
import { dayTime, HOUR, limitLabel, limitMore, limitNow, limitName, spanOf, SPEND } from './limits'
import { isTight, programs } from './machine'
import { testMore } from './results'
import { adds, flat, padTo, rowsOrNull, seg, size, widthOf } from './row'
import type { Item, Row, Seg } from './row'
import { contextOf, minutesLeft, paceFact } from './session'
import { tr } from './text'

type Alert = {
  /** Names what the alert is about, so that open details stay with it and not with its place in the list. */
  id: string
  head: string
  short: string
  tail: string
  /** A wait on the person is a warning: red stays for what has failed or runs out. */
  isWarning?: boolean
  more: (Row | string)[]
}

const alert = (id: string, head: string, short: string, tail: string, more: (Row | string)[] = []): Alert => ({
  id,
  head,
  short,
  tail: flat(tail),
  more,
})

const textOf = (item: Alert) => (item.tail ? `${item.head}: ${item.tail}` : item.head)

const NARROW_WIDTH = 60

const LIMIT_ALERT_FROM = 90
const DISK_ALERT_BELOW = 0.05

const badge = (item: Alert, width: number, isShort: boolean): Seg[] => [
  { text: `${ICON.alert} ${padTo(isShort ? item.short : item.head, width)} `, color: COLORS.ink, back: item.isWarning ? COLORS.warn : COLORS.bad, bold: true },
  ...(item.tail ? [seg(` ${item.tail}`, TEXT)] : []),
]

/** A compiler error as the message first and the file after it, so that a cut costs the file: `A.cs(12,5): error CS0103: no such name`. */
const errorLine = (raw: string) => {
  const match = /^(\S+?)(?:\((\d+)(?:,\d+)?\)|:(\d+)(?::\d+)?)?:?\s+(?:error\s+)?CS\d{4}:?\s*(.*)$/.exec(flat(raw))
  if (!match) return flat(raw).replace(/ CS\d{4}\b:?/, '')
  const [, path, lineInParens, lineAfterColon, message] = match
  const line = lineInParens ?? lineAfterColon
  const file = `${(path ?? '').split(/[\\/]/).pop()}${line ? `:${line}` : ''}`
  return message ? `${message} · ${file}` : file
}

const memoryAlerts = (snap: Snap | null): Alert[] => {
  if (!snap || !isTight(snap) || !snap.commit) return []
  const [used, total] = snap.commit
  const biggest = snap.top[0]
  const words = tr().alerts
  const tail = biggest
    ? words.memoryHeld(size(used), size(total), biggest.name, size(biggest.bytes))
    : words.memoryUsed(size(used), size(total))
  return [alert('memory', words.memoryRunsOut, words.memory, tail, programs(snap))]
}

const testAlerts = (runs: TestRun[], now: number): Alert[] =>
  runs
    .filter(run => run.failed > 0)
    .map(run =>
      alert(
        `tests-${run.name}`,
        tr().alerts.testsFailed(run.failed, run.name),
        tr().alerts.failed(run.failed),
        run.names.join(', '),
        testMore(run, now),
      ),
    )

/** Claude Code compacts by itself where it knows its threshold; only without one the person has to act. */
const contextAlerts = (deck: Deck, snap: Snap | null): Alert[] => {
  const context = contextOf(deck)
  if (!context || context.compactAt || context.pct < context.badFrom) return []
  const percent = Math.round(context.pct)
  const left = minutesLeft(snap?.trend, context.room)
  const words = tr().alerts
  return [alert('context', words.contextFull(percent), words.context(percent), words.runCompact, paceFact(left, 'full'))]
}

/** `id` names the limit the same in every language, so that its open details stay with it. */
type LimitReading = { id: string; name: string; pct: number; resetsAt: number | null | undefined; lengthMs: number; at?: number }

const limitAlerts = (deck: Deck, snap: Snap | null, now: number): Alert[] => {
  const words = tr().alerts
  const claude = deck.usage.limits.flatMap((limit): LimitReading[] => {
    const name = limitName(limit.kind)
    if (!name) return []
    const reading = limitNow(limit, now)
    if (name === SPEND) return [{ id: 'Claude spend limit', name: words.claudeSpend, pct: reading.pct, resetsAt: reading.resetsAt, lengthMs: 0 }]
    const lengthMs = (name === '5 hours' ? 5 : 168) * HOUR
    return [{ id: `Claude ${name}`, name: words.claudeLimit(limitLabel(name)), pct: reading.pct, resetsAt: reading.resetsAt, lengthMs }]
  })
  const limitsOf = (tool: string, limits: OutsideLimit[] = []) =>
    limits.map((limit): LimitReading => {
      const { pct, resetsAt } = limitNow(limit, now)
      const name = `${tool} ${spanOf(limit.minutes)}`
      const at = limit.at ? { at: limit.at } : {}
      return { id: `${tool} ${limit.minutes} min`, name, pct, resetsAt, lengthMs: limit.minutes * 60_000, ...at }
    })
  return [...claude, ...limitsOf('Codex', snap?.codex?.limits)]
    .filter(limit => limit.pct >= LIMIT_ALERT_FROM)
    .map(limit =>
      alert(
        `limit-${limit.id}`,
        limit.name,
        limit.name,
        limit.resetsAt ? words.usedUntil(Math.round(limit.pct), dayTime(limit.resetsAt, now)) : words.used(Math.round(limit.pct)),
        limitMore(limit.pct, limit.resetsAt, limit.lengthMs, now, limit.at),
      ),
    )
}

const diskAlerts = (snap: Snap | null): Alert[] =>
  (snap?.disks ?? [])
    .filter(disk => disk.free / disk.total < DISK_ALERT_BELOW)
    .map(disk =>
      alert(`disk-${disk.letter}`, tr().alerts.diskLeft(disk.letter, size(disk.free)), tr().alerts.disk(disk.letter, size(disk.free)), ''),
    )

export const alertItems = (deck: Deck, snap: Snap | null, runs: TestRun[], now: number, width = Infinity): Item[] => {
  const alerts = [
    ...memoryAlerts(snap),
    ...testAlerts(runs, now),
    ...contextAlerts(deck, snap),
    ...limitAlerts(deck, snap, now),
    ...diskAlerts(snap),
  ]
  const isShort = width < NARROW_WIDTH
  const longest = Math.max(0, ...alerts.map(item => widthOf(isShort ? item.short : item.head)))
  return alerts.map(item => {
    const row = badge(item, longest, isShort)
    const saying = adds(row, width, [textOf(item)]) ? [textOf(item)] : []
    const details = adds(row, width, item.more) ? item.more : []
    const face: Item['face'] = { kind: 'alert', head: flat(item.head), tail: item.tail, isWarning: item.isWarning ?? false }
    return { key: `alert-${item.id}`, row, more: rowsOrNull([...saying, ...details]), face }
  })
}
