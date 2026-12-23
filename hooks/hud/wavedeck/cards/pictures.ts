import { LEAST_AHEAD } from '../limits'
import type { IconName } from '../face'
import { CLAUDE, COLORS } from '../look'
import { mix } from '../row'
import type { Ink } from '../row'

/**
 * The pictures of the cards as SVG sources: pure, so that the same reading gives the same source and the app keeps its image.
 * A picture that fills a row has no viewBox: the app gives the image the row's width, and what stands in percents of it keeps
 * its round ends at any width.
 */
const NS = 'xmlns="http://www.w3.org/2000/svg"'

const clamp = (percent: number) => Math.min(100, Math.max(0, percent))

const fixed = (value: number) => String(Math.round(value * 10) / 10)

// ---------------------------------------------------------------- icons

/** The signs the cards have beside the ones a face names. */
type CardIcon = IconName | 'wavedeck' | 'open' | 'child'

/** One set: a 16px square, a line of one weight, round ends, the drawing within 2 to 14. */
const ICONS: Record<CardIcon, string> = {
  context: '<path d="M8 2.5l5.5 2.8L8 8.1 2.5 5.3zM2.5 8L8 10.8 13.5 8M2.5 10.7L8 13.5l5.5-2.8"/>',
  hours: '<circle cx="8" cy="8" r="5.6"/><path d="M8 4.9V8l2.2 1.5"/>',
  days: '<rect x="2.6" y="3.4" width="10.8" height="10" rx="1.8"/><path d="M2.6 6.7h10.8M5.5 2.2v2.2M10.5 2.2v2.2"/>',
  cost: '<path d="M10.9 5.3C10.4 4.3 9.4 3.8 8 3.8c-1.7 0-2.9.8-2.9 2.1S6.2 7.6 8 8s3 .9 3 2.2-1.3 2.1-3 2.1c-1.5 0-2.6-.6-3.1-1.7M8 2.2v11.6"/>',
  branch: '<circle cx="5" cy="4" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="11.2" cy="5.4" r="1.7"/><path d="M5 5.7v4.6M11.2 7.1c0 2.5-4.2 1.9-5.8 3.6"/>',
  git: '<circle cx="8" cy="8" r="2.5"/><path d="M2.2 8h3.3M10.5 8h3.3"/>',
  project: '<path d="M2.4 12.2V4.6c0-.7.5-1.2 1.2-1.2h2.7l1.5 1.7h4.6c.7 0 1.2.5 1.2 1.2v5.9c0 .7-.5 1.2-1.2 1.2H3.6c-.7 0-1.2-.5-1.2-1.2z"/>',
  checks: '<path d="M8 2.2l4.8 1.8v3.7c0 3-2 5-4.8 6.1-2.8-1.1-4.8-3.1-4.8-6.1V4z"/><path d="M5.9 8l1.5 1.5 2.8-3"/>',
  tests: '<path d="M6.3 2.4h3.4M6.9 2.4v4L3.5 12c-.5.9 0 1.7 1 1.7h7c1 0 1.5-.8 1-1.7L9.1 6.4v-4M5 9.9h6"/>',
  ram: '<rect x="2.2" y="4.8" width="11.6" height="6.4" rx="1.2"/><path d="M5.2 7v2M8 7v2M10.8 7v2M4.4 11.2v1.6M8 11.2v1.6M11.6 11.2v1.6"/>',
  cpu: '<rect x="4" y="4" width="8" height="8" rx="1.4"/><path d="M6.3 2.2V4M9.7 2.2V4M6.3 12v1.8M9.7 12v1.8M2.2 6.3H4M2.2 9.7H4M12 6.3h1.8M12 9.7h1.8"/>',
  gpu: '<rect x="2.2" y="4" width="11.6" height="7.2" rx="1.4"/><circle cx="8" cy="7.6" r="1.9"/><path d="M4.6 11.2v2M7.4 11.2v2"/>',
  vram: '<rect x="2.2" y="4" width="11.6" height="7.2" rx="1.4"/><path d="M5.2 6.4v2.4M8 6.4v2.4M10.8 6.4v2.4M4.6 11.2v2M7.4 11.2v2"/>',
  disk: '<ellipse cx="8" cy="4.5" rx="5.2" ry="2.1"/><path d="M2.8 4.5v7c0 1.2 2.3 2.1 5.2 2.1s5.2-.9 5.2-2.1v-7M2.8 8c0 1.2 2.3 2.1 5.2 2.1s5.2-.9 5.2-2.1"/>',
  alert: '<path d="M8 2.6l5.9 10.6H2.1zM8 6.6v3M8 11.4v.1"/>',
  done: '<path d="M3.4 8.6l3 3 6.2-7"/>',
  failed: '<path d="M4 4l8 8M12 4l-8 8"/>',
  stopped: '<rect x="4" y="4" width="8" height="8" rx="1.6"/>',
  running: '<circle cx="8" cy="8" r="4.6" fill="currentColor"/>',
  wavedeck: '<rect x="2" y="2" width="12" height="12" rx="3.4"/><path d="M2.4 8.1C4 9.9 6 9.9 8 8.5S12 7.1 13.6 8.9v1.7a3 3 0 0 1-3 3H5.4a3 3 0 0 1-3-3z" fill="currentColor" stroke="none"/>',
  open: '<path d="M3.5 6l4.5 4.5L12.5 6"/>',
  child: '<path d="M3.5 1.5v5C3.5 8.2 4.6 9.3 6.3 9.3h6.2"/>',
}

export const iconPicture = (name: CardIcon, color: Ink, size = 14) =>
  `<svg ${NS} width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" color="${color}" stroke="${color}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`

/** The dot of what runs now, and a slow ring that leaves it: the one thing that moves beside the light and the clocks. The same
 * source for every row, so that all dots breathe together. */
export const dotPicture = (color: Ink, isStill: boolean) => {
  const pulse = `<style>.p{animation:p 2.8s ease-out infinite}@keyframes p{0%{r:3px;opacity:.5}70%,100%{r:5.9px;opacity:0}}@media(prefers-reduced-motion:reduce){.p{display:none}}</style><circle class="p" cx="7" cy="7" r="3" fill="${color}"/>`
  return `<svg ${NS} width="12" height="12" viewBox="1 1 12 12">${isStill ? '' : pulse}<circle cx="7" cy="7" r="3.5" fill="${color}"/></svg>`
}

// ---------------------------------------------------------------- gauges

/** A share used. `mark` is how much of the time has passed: what is used past it is drawn in `over`. */
export type Share = { pct: number; mark?: number | null; ink: Ink; over?: Ink }

/** Where the own colour ends and where the fill does. */
const partsOf = ({ pct, mark = null, over }: Share) => {
  const to = clamp(pct)
  const isOver = over !== undefined && mark !== null && to - mark >= LEAST_AHEAD
  return { to, from: isOver ? clamp(mark) : to, isOver }
}

export const isAhead = (share: Share) => partsOf(share).isOver

/** Up to the mark the free part has a tint of the gauge's colour, as on the terminal: so much may still be used at an even pace. */
const reserveOf = ({ pct, mark = null, ink }: Share) => (mark === null || ink === COLORS.quiet || mark <= pct ? 0 : clamp(mark))
const reserveInk = (ink: Ink) => mix(COLORS.rail, ink, 0.28)

export const ringPicture = (share: Share, size = 46, thick = 5) => {
  const { to, from, isOver } = partsOf(share)
  const middle = size / 2
  const radius = middle - thick / 2 - 0.5
  const round = 2 * Math.PI * radius
  const arc = (start: number, end: number, color: Ink) =>
    end <= start
      ? ''
      : `<circle cx="${middle}" cy="${middle}" r="${fixed(radius)}" stroke="${color}" stroke-linecap="round" stroke-dasharray="${((round * (end - start)) / 100).toFixed(1)} ${round.toFixed(1)}" transform="rotate(${(start * 3.6 - 90).toFixed(1)} ${middle} ${middle})"/>`
  const tick = (percent: number, color: Ink, width: number) => {
    const angle = ((percent * 3.6 - 90) * Math.PI) / 180
    const at = (distance: number) => [Math.cos(angle), Math.sin(angle)].map(part => fixed(middle + distance * part))
    const [x1, y1] = at(radius - thick / 2 - 1)
    const [x2, y2] = at(radius + thick / 2 + 0.5)
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`
  }
  // SVG has no gradient along a line: short arcs, each over the end of the one before it.
  const amount = Math.max(1, Math.ceil(from / 2.5))
  const arcs = Array.from({ length: amount }, (_, i) =>
    arc((from * i) / amount, (from * (i + 1)) / amount, mix(dimmest(share.ink), share.ink, amount === 1 ? 1 : i / (amount - 1))),
  )
  // The tick stands in a gap of the card's own ground, so that it reads on the fill and on the track alike.
  const mark = share.mark == null ? '' : tick(clamp(share.mark), COLORS.card, 5) + tick(clamp(share.mark), COLORS.text, 2)
  const reserve = arc(to, reserveOf(share), reserveInk(share.ink))
  return `<svg ${NS} width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" stroke-width="${thick}"><circle cx="${middle}" cy="${middle}" r="${fixed(radius)}" stroke="${COLORS.rail}"/>${reserve}${isOver ? arc(from, to, share.over!) : ''}${isEven(share.ink) ? arc(0, from, share.ink) : arcs.join('')}${mark}</svg>`
}

/** An owner's colour brightens to the end of what is used; yellow, red and grey are even, as on the terminal. */
const isEven = (ink: Ink) => ink === COLORS.warn || ink === COLORS.bad || ink === COLORS.quiet
const dimmest = (ink: Ink) => mix(COLORS.rail, ink, 0.5)

const rail = (height: number, color: Ink) => `<rect width="100%" height="${height}" rx="${height / 2}" fill="${color}"/>`

const span = (from: number, to: number, height: number, color: Ink) =>
  to <= from ? '' : `<rect x="${fixed(from)}%" width="${fixed(to - from)}%" height="${height}" rx="${height / 2}" fill="${color}"/>`

const rising = (from: number, to: number, height: number, color: Ink) =>
  isEven(color)
    ? span(from, to, height, color)
    : `<defs><linearGradient id="g"><stop stop-color="${dimmest(color)}"/><stop offset="1" stop-color="${color}"/></linearGradient></defs>${span(from, to, height, 'url(#g)')}`

/** A bar as wide as its row. */
export const barPicture = (share: Share, height = 6) => {
  const { to, from, isOver } = partsOf(share)
  const mark =
    share.mark == null
      ? ''
      : `<svg x="${fixed(clamp(share.mark))}%" overflow="visible"><rect x="-3" width="6" height="${height}" fill="${COLORS.card}"/><rect x="-1" width="2" height="${height}" fill="${COLORS.text}"/></svg>`
  return `<svg ${NS} height="${height}">${rail(height, COLORS.rail)}${span(0, reserveOf(share), height, reserveInk(share.ink))}${isOver ? span(0, to, height, share.over!) : ''}${rising(0, from, height, share.ink)}${mark}</svg>`
}

/** The shortest piece of work still seen on a lane, in percent. */
const LEAST_WORK = 2

/** When a job worked, on a lane that ends now: `from` and `to` in percents of it. In half percents, so that a lane that has
 * hardly moved keeps its image. */
export const lanePicture = (from: number, to: number, color: Ink, height = 4) => {
  const half = (value: number) => Math.round(clamp(value) * 2) / 2
  const start = Math.min(half(from), 100 - LEAST_WORK)
  return `<svg ${NS} height="${height}">${rail(height, COLORS.rail)}${span(start, Math.max(half(to), start + LEAST_WORK), height, color)}</svg>`
}

/** The last checks, the newest at the right: the more a verdict needs a look, the taller its stroke. */
const CHECK_HEIGHTS = { rule: 5, cleared: 8, ask: 11, deny: 14 }

export const checksPicture = (recent: { ink: Ink; verdict: keyof typeof CHECK_HEIGHTS }[]) => {
  const strokes = recent.map(({ ink, verdict }, index) => {
    const height = CHECK_HEIGHTS[verdict]
    return `<rect x="${index * 5}" y="${(14 - height) / 2}" width="3" height="${height}" rx="1.5" fill="${ink}"/>`
  })
  return `<svg ${NS} width="${checksWidth(recent.length)}" height="14">${strokes.join('')}</svg>`
}

export const checksWidth = (amount: number) => Math.max(1, amount * 5 - 2)

// ---------------------------------------------------------------- charts

const MOST_POINTS = 120

/** Readings as at most MOST_POINTS levels, each with its neighbours: a load jumps, its picture should not. */
const levelsOf = (values: number[]) => {
  const per = Math.max(1, Math.ceil(values.length / MOST_POINTS))
  const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length)
  // The groups are counted from the newest: its end is always the last reading.
  const groups = Array.from({ length: Math.ceil(values.length / per) }, (_, index) => {
    const end = values.length - index * per
    return mean(values.slice(Math.max(0, end - per), end))
  }).reverse()
  return groups.map((_, index) => mean(groups.slice(Math.max(0, index - 1), index + 2)))
}

/** A load's history as a smooth area, 0 to 100 from the bottom to the top, with a line of dashes at 50. */
export const areaPicture = (values: number[], color: Ink, height: number) => {
  const levels = levelsOf(values.length > 1 ? values : [values[0] ?? 0, values[0] ?? 0])
  const points = levels.map((level, index) => [(index * 1000) / (levels.length - 1), 1.5 + (height - 2.5) * (1 - clamp(level) / 100)] as const)
  const path = points.reduce((out, [x, y], index) => {
    const before = points[index - 1]
    if (!before) return `M${fixed(x)} ${fixed(y)}`
    const middle = fixed((before[0] + x) / 2)
    return `${out}C${middle} ${fixed(before[1])} ${middle} ${fixed(y)} ${fixed(x)} ${fixed(y)}`
  }, '')
  const half = fixed(1.5 + (height - 2.5) / 2)
  const fade = `<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".36"/><stop offset="1" stop-color="${color}" stop-opacity=".05"/></linearGradient>`
  return `<svg ${NS} height="${height}"><defs>${fade}</defs><line x2="100%" y1="${half}" y2="${half}" stroke="${mix(COLORS.rail, COLORS.quiet, 0.45)}" stroke-dasharray="2 4"/><svg width="100%" height="${height}" viewBox="0 0 1000 ${height}" preserveAspectRatio="none"><path d="${path}V${height}H0Z" fill="url(#f)"/><path d="${path}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg></svg>`
}

// ---------------------------------------------------------------- the light

/** A light on the outline: its length and place in thousandths of the way round, and the seconds one round takes; less than 0 goes back. */
const LIGHTS = [
  { glint: 0.45, length: 150, seconds: 19, start: 0 },
  { glint: 0.12, length: 190, seconds: -27, start: 0.36 },
  { glint: 0.8, length: 110, seconds: 31, start: 0.7 },
]
/** Strokes laid over each other, each shorter than the last, so that a light fades to both its ends. */
const LAYERS = 12

/**
 * The outline of a card with Claude's light going round it. The app draws an Svg as an image, whose own animation runs at the
 * screen's rate with no hook and no timer, and it keeps that image over a redraw as long as the source stays the same: so nothing
 * in it may change with the time. Its sizes are percents of the image, which the card stretches to itself (`card`).
 */
export const lightPicture = (own: Ink = CLAUDE, radius = 11.25) => {
  const css = LIGHTS.map(({ seconds }, index) => {
    const to = `calc(var(--o) ${seconds > 0 ? '-' : '+'} 1000px)`
    return `.l${index}{animation:r${index} ${Math.abs(seconds)}s linear infinite}@keyframes r${index}{from{stroke-dashoffset:var(--o)}to{stroke-dashoffset:${to}}}`
  }).join('')
  const strokes = LIGHTS.flatMap(({ glint, length, seconds, start }, index) =>
    Array.from({ length: LAYERS }, (_, layer) => {
      const long = (length * (layer + 1)) / LAYERS
      const style = `stroke-dasharray:${long.toFixed(1)} ${(1000 - long).toFixed(1)};animation-delay:${(-Math.abs(seconds) * start).toFixed(2)}s;--o:${(long / 2).toFixed(1)}px`
      return `<rect pathLength="1000" class="l${index}" stroke="${mix(own, COLORS.glint, glint)}" style="${style}"/>`
    }),
  ).join('')
  const rect = `rect{x:.75px;y:.75px;width:calc(100% - 1.5px);height:calc(100% - 1.5px);rx:${radius}px;fill:none;stroke-width:1.5;stroke-opacity:.17}`
  const still = '@media(prefers-reduced-motion:reduce){rect[class^=l]{display:none}}'
  return `<svg ${NS}><style>${rect}.b{stroke:${mix(own, COLORS.card, 0.55)};stroke-opacity:1}${css}${still}</style><rect class="b"/>${strokes}</svg>`
}
