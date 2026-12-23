import type { GaugeFace, IconName } from './face'
import { COLORS, TEXT, LABEL, QUIET, TRACK, COMPUTER, ICON, lookOf, moon } from './look'
import type { Grid } from './grid'
import { LEAST_AHEAD } from './limits'
import { glow, lead, merged, mix, RED_FROM, seg, shade } from './row'
import type { Ink, Live, Row, Seg } from './row'

const WARN_FROM = 75

/** A full block would join the row above. */
const LEVELS = '▁▂▃▄▅▆▇'

const clampPercent = (percent: number) => Math.min(100, Math.max(0, percent))

/** A bar is three eighths high, so that rows of bars stay apart. Its mark is a letter, not a block: higher than the bar, but two
 * of them in rows that follow do not join into one line. */
const LINE = { bar: '▃', mark: '|' }

/** An owner's colour brightens to the end of what is used, where the eye looks for the level. Yellow, red and grey are even: a
 * warning is one loud piece. */
const isEven = (ink: Ink) => ink === COLORS.warn || ink === COLORS.bad || ink === QUIET
const DIMMEST = 0.65
const litInk = (ink: Ink, part: number) => (isEven(ink) ? ink : glow(mix(COLORS.card, ink, DIMMEST), ink, part))

/** What is free steps back; up to the mark it has a tint of the bar's colour: so much may still be used at an even pace. */
const freeInk = () => mix(COLORS.card, TRACK, 0.5)
const reserveInk = (ink: Ink) => (ink === QUIET ? freeInk() : mix(COLORS.card, ink, 0.4))

/** What rounds to half a cell, and what to a whole one. */
const HALF_FROM = 0.25
const WHOLE_FROM = 0.75

/** The cells of a bar, in steps of half a cell and never empty above zero; `dim` (0 to 1) fades the last lit one. `mark` is a second
 * level, in percent, shown as a stroke; with `isAhead` what is past it is yellow. */
export const cellsOf = (percent: number, width: number, ink: Ink, dim = 0, mark: number | null = null, isAhead = false): Seg[] => {
  const level = percent > 0 ? Math.max(WHOLE_FROM, (clampPercent(percent) / 100) * width) : 0
  const isLastLit = (cell: number) => level - cell - 1 < HALF_FROM
  const markCell = mark === null ? -1 : Math.min(width - 1, Math.floor((clampPercent(mark) / 100) * width))
  // Over the only lit cell the mark would say that nothing is used.
  const markAt = markCell === 0 && percent > 0 && isLastLit(0) ? -1 : markCell
  // The last whole cell has the full colour: a half one after it is a blend.
  const lastUsed = Math.floor(level - WHOLE_FROM)
  // The mark may stand on the last cell itself.
  const lastOwn = markAt >= 0 && (isAhead || markAt === lastUsed) ? markAt - 1 : lastUsed
  return merged(
    Array.from({ length: width }, (_, cell) => {
      if (cell === markAt) return seg(LINE.mark, ink === QUIET ? QUIET : TEXT, true)
      const part = level - cell
      const free = cell < markAt ? reserveInk(ink) : freeInk()
      if (part < HALF_FROM) return seg(LINE.bar, free)
      const lit = isAhead && cell > markAt ? COLORS.warn : litInk(ink, lastOwn > 0 ? cell / lastOwn : 1)
      const shown = isLastLit(cell) ? mix(TRACK, lit, 1 - dim * 0.7) : lit
      return seg(LINE.bar, part < WHOLE_FROM ? mix(free, shown, 0.5) : shown)
    }),
  )
}

export const barOf = (key: string, percent: number, width: number, ink: Ink, mark: number | null = null, isAhead = false): Live => ({
  live: 'gauge',
  key: `gauge-${key}`,
  width,
  props: { pct: Math.round(percent), width, ink, mark, isAhead, look: lookOf() },
  still: cellsOf(percent, width, ink, 0, mark, isAhead),
})

/** Used faster than time goes. */
const isAheadOf = ({ pct, mark, isTooEarly, isQuiet }: GaugeFace) => mark !== null && !isTooEarly && !isQuiet && pct - mark >= LEAST_AHEAD

/** One rule for every drawing of a gauge: red is nearly gone, yellow is high or used ahead of the time, grey is an old reading. */
export const gaugeInk = (face: GaugeFace): Ink => {
  if (face.isQuiet) return QUIET
  return face.ink === face.own && isAheadOf(face) ? COLORS.warn : face.ink
}

const isWarned = (face: GaugeFace) => !face.isQuiet && gaugeInk(face) !== face.own

/** The sign of a warning. A high limit that still lasts until its reset is yellow without one. */
export const hasAlarm = (face: GaugeFace) => {
  const lasts = face.mark !== null && !face.isTooEarly && !isAheadOf(face)
  return isWarned(face) && (face.ink === COLORS.bad || !lasts)
}

export const percentInk = (face: GaugeFace): Ink => {
  if (isWarned(face)) return gaugeInk(face)
  return face.isQuiet ? LABEL : TEXT
}

/** While the number is not high only what is past the mark is yellow. */
export const gaugeBar = (key: string, face: GaugeFace, width: number): Live =>
  barOf(key, face.pct, width, face.isQuiet ? QUIET : face.ink, face.mark, face.ink === face.own && isAheadOf(face))

/** One cell of a chart drawn as a picture: how full it is, 0 to 1 of its row, and its colour. */
export type BarCell = { fill: number; color: Ink }

/** A chart in a row: eighth blocks on the terminal; where the face is proportional and its blocks come from another face that
 * leaves gaps between rows, the same cells drawn as a picture (`barsPicture`). Never a moving part. */
export const barsOf = (key: string, cells: BarCell[], still: Seg[], rows = 1): Live => ({
  live: 'bars',
  key: `bars-${key}`,
  width: cells.length,
  props: { cells, rows },
  still: merged(still),
})

/** The cells as an SVG as wide as the row's slot and as tall as `rows` rows: each cell a column filled from the bottom. */
export const barsPicture = (cells: BarCell[]) => {
  const columns = cells
    .map((cell, index) =>
      cell.fill > 0
        ? `<rect x="${index + 0.08}" y="${((1 - cell.fill) * 8).toFixed(2)}" width="0.84" height="${(cell.fill * 8).toFixed(2)}" fill="${cell.color}"/>`
        : '',
    )
    .join('')
  // A width far past any slot: the drawing takes the slot's width and the given height, stretched to them.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${cells.length * 100}" height="8" viewBox="0 0 ${cells.length} 8" preserveAspectRatio="none">${columns}</svg>`
}

export const skyline = (values: number[], top: number, color: (value: number, index: number) => Ink): Row => {
  const cells = values.map((value, index): [Seg, BarCell] => {
    if (value <= 0) return [seg(' ', TRACK), { fill: 0, color: TRACK }]
    const level = Math.min(LEVELS.length - 1, Math.floor((value / Math.max(top, 1)) * LEVELS.length))
    const ink = color(value, index)
    return [seg(LEVELS[level] ?? '▇', ink), { fill: (level + 1) / 8, color: ink }]
  })
  return [barsOf(values.join(','), cells.map(([, cell]) => cell), cells.map(([still]) => still))]
}

type Bar = {
  key: string
  icon: IconName & (keyof typeof ICON | 'context')
  name: string
  pct: number
  details: Row
  /** The details whole, for the face, where the row draws a chart in their place or pads them. */
  words?: Row
  /** The details and what else is worth its room (`GaugeFace.whole`). */
  whole?: Row
  isQuiet?: boolean
  isTooEarly?: boolean
  owner?: string
  own: Ink
  mark?: number | null
  warn?: number
  bad?: number
}

/** A gauge both ways from one spec: the row in cells, and what it says. */
type Gauge = { row: Row; face: GaugeFace }

export const budget = (
  {
    key, icon, name, pct, details, words = details, whole, isQuiet, isTooEarly, owner, own, mark = null,
    warn = WARN_FROM, bad = RED_FROM,
  }: Bar,
  grid: Grid,
): Gauge => {
  const percent = Math.round(pct)
  const face: GaugeFace = {
    kind: 'gauge',
    icon,
    name,
    pct: clampPercent(percent),
    own,
    ink: shade(percent, own, warn, bad),
    mark: mark === null ? null : clampPercent(mark),
    detail: words,
    ...(whole ? { whole } : {}),
    ...(isQuiet ? { isQuiet } : {}),
    ...(isTooEarly ? { isTooEarly } : {}),
    ...(owner ? { owner } : {}),
  }
  const sign = icon === 'context' ? moon(pct) : ICON[icon]
  return {
    row: [
      // A warning has a sign of its own: not every eye tells its colour.
      ...lead(hasAlarm(face) ? ICON.alert : sign, name, gaugeInk(face)),
      ...(grid.barWidth > 0 ? [gaugeBar(key, face, grid.barWidth)] : []),
      seg(`${percent}%`.padStart(5), percentInk(face), true),
      ...(grid.hasDetails && details.length > 0 ? [seg('  '), ...details] : []),
    ],
    face,
  }
}

export const load = (spec: Omit<Bar, 'own'>, grid: Grid) => budget({ ...spec, own: COMPUTER }, grid)

export const pairOf = (used: string, total: string): Row => [seg(used, TEXT), seg(` / ${total}`, QUIET)]
