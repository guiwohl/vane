import type { Snap, LogTrend, Trend } from './types'
import type { Line } from './deck'
import type { ChartFace } from './face'
import { TEXT, LABEL, QUIET, TRACK, CLAUDE, COMPUTER, ICON, COLORS } from './look'
import { barsOf, skyline } from './bars'
import type { BarCell } from './bars'
import type { Grid } from './grid'
import { fact, LEAD_WIDTH, lengthOf, mix, padTo, RED_FROM, rowsOrNull, seg, shade } from './row'
import type { Columns, Ink, Item, Live, Row, Seg } from './row'
import { tr } from './text'

const READINGS_KEPT = 240
const READINGS_PER_CELL = 4
const READING_MS = 3000
const CONTEXT_KEPT = 40
const CONTEXT_EVERY_MS = 30_000
const EIGHTHS = ' ▁▂▃▄▅▆▇█'

const contextReadings = (was: Trend['context'], used: number | null, now: number): Trend['context'] => {
  if (used === null) return was
  const last = was[was.length - 1]
  if (last && used < last.tokens) return [{ at: now, tokens: used }]
  if (last && now - last.at < CONTEXT_EVERY_MS) return was
  return [...was, { at: now, tokens: used }].slice(-CONTEXT_KEPT)
}

export const trendOf = (old: Trend | undefined, snap: Snap, used: number | null, now: number, log: Line[] = []): Trend => {
  const was = old ?? { n: 0, cpu: [], gpu: [], context: [] }
  return {
    n: was.n + 1,
    cpu: [...was.cpu, snap.cpu ?? 0].slice(-READINGS_KEPT),
    gpu: [...was.gpu, snap.gpu?.pct ?? 0].slice(-READINGS_KEPT),
    context: contextReadings(was.context, used, now),
    log: logTrend(was.log, log, now),
  }
}

/** The last `width` cells of a load, each the highest of its `per` readings; null before the first reading. Cells keep their
 * readings as new ones come, so the chart moves and does not boil. */
const cellsOver = (values: number[], readingCount: number, width: number, per: number): (number | null)[] => {
  const cells = new Map<number, number>()
  values.forEach((value, index) => {
    const cell = Math.floor((readingCount - values.length + index) / per)
    cells.set(cell, Math.max(cells.get(cell) ?? 0, value))
  })
  const newest = Math.floor((readingCount - 1) / per)
  return Array.from({ length: width }, (_, index) => cells.get(newest - width + 1 + index) ?? null)
}

/** The top of a one-row chart: the first quarter above every value. A row has seven steps: on a scale to 100 a calm load would be
 * a flat line, and the percent that compares it with its neighbour stands beside it. Tall charts go to 100, all of them. */
const topOf = (values: (number | null)[]) =>
  Math.min(100, Math.max(25, Math.ceil(Math.max(0, ...values.map(value => value ?? 0)) / 25) * 25))

const TALL_TOP = 100

/** History is calm whatever it was: a peak that is over is no alarm, and the words say how high it got. */
const historyInk = (strength = 0.7) => mix(COLORS.card, COMPUTER, strength)

const isHot = (values: number[]) => nowOf(values) >= RED_FROM

const nowOf = (values: number[]) => Math.round(values[values.length - 1] ?? 0)

/** One row of history, the brighter the nearer to now. */
export const chart = (values: number[], readingCount: number, width: number): Row => {
  const cells = cellsOver(values, readingCount, width, READINGS_PER_CELL)
  return skyline(
    cells.map(value => (value === null ? 0 : Math.max(value, 1))),
    topOf(cells),
    (_, index) => {
      const age = Math.ceil((index * 5) / Math.max(1, width - 1)) / 5
      return index === width - 1 && isHot(values) ? COLORS.bad : historyInk(0.5 + 0.45 * age)
    },
  )
}

const minutesOf = (ms: number) => Math.max(1, Math.round(ms / 60_000))

const durationWord = (ms: number) => {
  const minutes = minutesOf(ms)
  const words = tr().charts
  if (minutes < 60) return words.minutes(minutes)
  const hours = Math.floor(minutes / 60)
  return minutes % 60 > 0 ? words.hoursMinutes(hours, minutes % 60) : words.hours(hours)
}

export const spanWord = (table: { from: number }, now: number) => durationWord(now - table.from)

/** The known history over `width` cells: early readings are drawn wider, later ones share cells. */
const historyOver = (values: number[], readingCount: number, width: number): (number | null)[] => {
  const wide = Math.max(1, Math.floor(width / Math.max(1, values.length)))
  const shared = Math.max(1, Math.ceil(values.length / width))
  const cells = cellsOver(values, readingCount, Math.ceil(width / wide), shared)
  return cells.flatMap(value => Array.from({ length: wide }, () => value)).slice(-width)
}

/** As in a gauge's row: a warning has a sign of its own. */
const headSign = (icon: string, now: number): Seg => {
  const ink = shade(now, COMPUTER)
  return seg(`${ink === COMPUTER ? icon : ICON.alert} `, ink)
}

const tallHeads = (icon: string, name: string, note: Row, now: number, highest: number, span: string, height: number): Row[] => {
  const under = (row: Row): Row => [seg('  '), ...row, seg(' '.repeat(Math.max(0, LEAD_WIDTH - 2 - lengthOf(row))))]
  return [
    [headSign(icon, now), seg(padTo(name, 4), LABEL), seg(`${now}%`.padStart(4), shade(now, TEXT), true), seg(' ')],
    ...(height > 3 && note.length > 0 ? [under(note)] : []),
    under([seg(tr().charts.peak(highest), QUIET)]),
    under([seg(span, QUIET)]),
  ]
}

/** A tall chart where the face is proportional: its words on one row, then the history as one picture `height - 1` rows tall,
 * whose columns rise as high as their load (a chart drawn in rows of blocks falls apart there between the rows). */
export const pictureChart = (icon: string, name: string, note: Row, values: number[], readingCount: number, width: number, height: number): Row[] => {
  const room = Math.max(1, width - 2)
  const cells = historyOver(values, readingCount, room)
  const highest = Math.round(Math.max(0, ...cells.map(value => value ?? 0)))
  const now = nowOf(values)
  const span = durationWord(values.length * READING_MS)
  const words: Row = [
    headSign(icon, now),
    seg(`${name} `, LABEL),
    seg(`${now}%`, shade(now, TEXT), true),
    ...(note.length > 0 ? [seg('  '), ...note] : []),
    seg(`  ${tr().charts.peak(highest)}`, QUIET),
    seg(` · ${span}`, QUIET),
  ]
  const picture = cells.map((value, index): [Seg, BarCell] => {
    if (value === null) return [seg(' ', TRACK), { fill: 0, color: TRACK }]
    const color = index === room - 1 && isHot(values) ? COLORS.bad : historyInk()
    return [seg('▇', color), { fill: Math.max(0.02, value / TALL_TOP), color }]
  })
  return [words, [seg('  '), barsOf(`${name}-picture`, picture.map(([, cell]) => cell), picture.map(([still]) => still), height - 1)]]
}

/** A tall chart is the brighter the higher: a peak stands out, and the ground it stands on stays behind the limits. */
const heightInk = (below: number, height: number) => historyInk(0.4 + 0.55 * (height > 1 ? below / (height - 1) : 1))

export const tallChart = (icon: string, name: string, note: Row, values: number[], readingCount: number, width: number, height: number): Row[] => {
  const room = Math.max(1, width - LEAD_WIDTH)
  const cells = historyOver(values, readingCount, room)
  const highest = Math.round(Math.max(0, ...cells.map(value => value ?? 0)))
  const span = durationWord(values.length * READING_MS)
  const heads = tallHeads(icon, name, note, nowOf(values), highest, span, height)
  return Array.from({ length: height }, (_, index): Row => {
    const below = height - 1 - index
    const line = cells.map((value, column): [Seg, BarCell] => {
      if (value === null) return [seg(' ', TRACK), { fill: 0, color: TRACK }]
      const eighths = Math.round((value / TALL_TOP) * height * 8) - below * 8
      const least = below === 0 ? 1 : 0
      const color = column === room - 1 && isHot(values) ? COLORS.bad : heightInk(below, height)
      const level = Math.max(least, Math.min(8, eighths))
      return [seg(EIGHTHS[level] ?? ' ', color), { fill: level / 8, color }]
    })
    const bars = barsOf(`${name}-${index}`, line.map(([, cell]) => cell), line.map(([still]) => still))
    return [...(heads[index] ?? [seg(' '.repeat(LEAD_WIDTH))]), bars]
  })
}

const peak = (values: number[] | undefined): Row[] => {
  if (!values || values.length <= 3) return []
  const ms = values.length * READING_MS
  const highest = Math.round(Math.max(...values))
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  const words = tr().charts
  const inLast = minutesOf(ms) === 1 ? words.highestInLastMinute(highest) : words.highestInLast(highest, durationWord(ms))
  return [fact(words.highest, inLast), fact(words.onAverage, `${Math.round(average)}%`)]
}

const busyThreads = (snap: Snap) => Math.round(((snap.cpu ?? 0) / 100) * snap.threads)

export const heatOf = (temperature: number): Ink => {
  if (temperature < 80) return TEXT
  return temperature < 88 ? COLORS.warn : COLORS.bad
}

export const cpuMore = (snap: Snap): Row[] => [
  fact(tr().charts.busy, tr().charts.busyThreads(busyThreads(snap), snap.threads)),
  ...peak(snap.trend?.cpu),
]

export const gpuMore = (snap: Snap, shown: { temp: boolean; power: boolean }): Row[] => {
  const { gpu } = snap
  if (!gpu) return []
  const words = tr().charts
  return [
    ...(shown.temp ? [] : [fact(words.temperature, `${gpu.temp} °C`, heatOf(gpu.temp))]),
    ...(shown.power || gpu.watts <= 0 ? [] : [fact(words.power, words.watts(Math.round(gpu.watts)))]),
    ...peak(snap.trend?.gpu),
  ]
}

type Gpu = NonNullable<Snap['gpu']>

/** Its heat, and its power where the card tells it. */
export const gpuNotes = (gpu: Gpu): Row[] => [
  [seg(`${gpu.temp}°`, heatOf(gpu.temp))],
  ...(gpu.watts > 0 ? [[seg(tr().charts.watts(Math.round(gpu.watts)), QUIET)]] : []),
]

/** The histories whole, for a picture of any size; none before the first reading. */
export const chartFaces = (snap: Snap): { face: ChartFace; more: Item['more'] }[] => {
  const { trend, gpu } = snap
  if (!trend) return []
  const faceOf = (icon: 'cpu' | 'gpu', name: string, values: number[], notes: Row[]): ChartFace => ({
    kind: 'chart',
    icon,
    name,
    now: nowOf(values),
    ink: shade(nowOf(values), COMPUTER),
    peak: Math.round(Math.max(0, ...values)),
    values: [...values],
    span: durationWord(values.length * READING_MS),
    notes,
  })
  return [
    ...(snap.cpu === null ? [] : [{ face: faceOf('cpu', 'CPU', trend.cpu, []), more: rowsOrNull(cpuMore(snap)) }]),
    ...(gpu ? [{ face: faceOf('gpu', 'GPU', trend.gpu, gpuNotes(gpu)), more: rowsOrNull(gpuMore(snap, { temp: true, power: true })) }] : []),
  ]
}

export const chartRows = (snap: Snap, grid: Grid, height: number, asPicture = false): Columns => {
  const { trend, gpu } = snap
  if (!trend) return { left: [], right: [] }
  const items = (icon: string, name: string, note: Row, values: number[], lines: Row[]): Item[] => {
    const rows = (asPicture ? pictureChart : tallChart)(icon, name, note, values, trend.n, grid.half, height)
    return rows.map((row, index) => ({
      key: `chart-${name}-${index}`,
      row,
      more: rowsOrNull(lines),
      block: { id: name, isFirst: index === 0, isLast: index === rows.length - 1 },
    }))
  }
  const gpuNote = gpu ? [seg(`${gpu.temp}°`, heatOf(gpu.temp)), ...(gpu.watts > 0 ? [seg(` ${tr().charts.watts(Math.round(gpu.watts))}`, QUIET)] : [])] : []
  return {
    left: snap.cpu === null ? [] : items(ICON.cpu, 'CPU', [], trend.cpu, cpuMore(snap)),
    right: gpu ? items(ICON.gpu, 'GPU', gpuNote, trend.gpu, gpuMore(snap, { temp: height > 3, power: height > 3 })) : [],
  }
}

const TICK_MS = 20_000
const TICKS_KEPT = 90
/** Flightdeck keeps its last 60 lines, a few minutes of a busy session. */
const LOG_LINES_KEPT = 60

export const logTrend = (old: LogTrend | undefined, log: Line[], now: number): LogTrend => {
  const first = log[0]?.at ?? now
  const isWhole = old && (log.length < LOG_LINES_KEPT || first <= old.last)
  const was = isWhole ? old : { since: first, last: -1, ticks: [] }
  const ticks = new Map(was.ticks.map(tick => [tick.i, { ...tick }]))
  for (const line of log) {
    if (line.at <= was.last) continue
    const index = Math.floor(line.at / TICK_MS)
    const tick = ticks.get(index) ?? { i: index, n: 0, bad: 0 }
    ticks.set(index, { i: index, n: tick.n + 1, bad: tick.bad + (line.kind === 'error' ? 1 : 0) })
  }
  const end = Math.floor(now / TICK_MS)
  const last = Math.max(was.last, log[log.length - 1]?.at ?? -1)
  return { since: was.since, last, ticks: [...ticks.values()].filter(tick => tick.i > end - TICKS_KEPT) }
}

export const activity = (trend: LogTrend, now: number, width = 15): Row => {
  const minutes = [5, 10, 15].find(candidate => now - trend.since <= candidate * 60_000) ?? 30
  const per = (minutes * 60_000) / TICK_MS / width
  const newest = Math.floor(now / TICK_MS / per)
  const cells = Array.from({ length: width }, (_, cell) =>
    trend.ticks.filter(tick => Math.floor(tick.i / per) === newest - width + 1 + cell),
  )
  const counts = cells.map(ticks => ticks.reduce((sum, tick) => sum + tick.n, 0))
  const top = Math.max(4, ...counts)
  const parts = cells.map(
    (ticks, index) => skyline([counts[index] ?? 0], top, () => (ticks.some(tick => tick.bad > 0) ? COLORS.bad : mix(TRACK, CLAUDE, 0.8)))[0] as Live,
  )
  const bars = barsOf('activity', parts.flatMap(part => part.props.cells as BarCell[]), parts.flatMap(part => part.still))
  return [bars, seg(` ${counts.reduce((sum, amount) => sum + amount, 0)}`, LABEL), seg(` ${tr().charts.inMinutes(minutes)}`, QUIET)]
}
