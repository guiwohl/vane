import type { Job } from '../agents'
import type { GaugeFace } from '../face'
import { COLORS } from '../look'
import type { Item } from '../row'
import { tr } from '../text'
import { card, cell, details, dot, EDGE, grow, inks, inset, numberInk, pxOf, ring, row, ROW_PX, text } from './kit'
import type { Kit } from './kit'
import { detailsOf, gaugeItems, isRunning, shareOf } from './sections'
import type { Faced } from './sections'
import { alertRow, statusNotes, statusPill } from './status'
import type { AlertItem } from './status'

/** In pixels: a row of the pane, a line of this card, and the card's own border and padding. */
const PX_PER_ROW = 20
const LINE = 24
const FRAME = 14

/** From this many columns the state and the gauges share a line. */
const ONE_LINE = 88
const MOST_ALERTS = 2
const RING = 18

const elementsOf = (kit: Kit) => kit.drawing.elements as any

const shortName = (item: Faced<GaugeFace>) => {
  const words = tr().status
  return ({ 'claude-5 hours': words.fiveHours, 'claude-7 days': words.sevenDays } as Record<string, string>)[item.key] ?? item.face.name
}

/** Pixels of a gauge beside its words: the ring, the gaps, the row's edge and the air to the next one. */
const AROUND = 44

type Words = { names: string[]; details: string[]; isTight: boolean; lines: number }

/** The longest words with which all the gauges fit `room`: all of them say more, or none does. */
const wordsOf = (items: Faced<GaugeFace>[], room: number): Words => {
  const faces = items.map(item => item.face)
  const [names, short, none] = [faces.map(face => face.name), items.map(shortName), faces.map(() => '')]
  const forms = [
    { names, details: detailsOf(faces, Infinity), isTight: false },
    { names, details: detailsOf(faces, 75), isTight: false },
    { names, details: none, isTight: false },
    { names: short, details: none, isTight: false },
  ]
  const widthOf = (name = '', detail = '') => AROUND + pxOf(`${name}100%`, 'footnote') + (detail ? pxOf(detail, 'caption') + 6 : 0)
  const fitting = forms.find(form => items.reduce((sum, _, index) => sum + widthOf(form.names[index], form.details[index]), 0) <= room)
  if (fitting) return { ...fitting, lines: 1 }
  // Not even so: the last of them go on to the next line.
  let [lines, used] = [1, 0]
  for (const name of short) {
    const width = widthOf(name) - 16
    if (used > 0 && used + width > room) [lines, used] = [lines + 1, 0]
    used += width
  }
  return { names: short, details: none, isTight: true, lines }
}

const gauge = (kit: Kit, item: Faced<GaugeFace>, name: string, detail: string, isTight: boolean) => {
  const { Box } = elementsOf(kit)
  const { face } = item
  const share = shareOf(face)
  const colors = inks()
  const alt = `${face.name}: ${Math.round(face.pct)}%`
  return row(kit, item, { label: alt, air: 0.2, isInLine: true, hasOwnMark: true, ownEnd: isTight ? 0.5 : EDGE }, named => (
    <Box gap={isTight ? 'xs' : 'sm'} alignItems="center" minWidth={0}>
      {ring(kit, share, RING, alt, 3) as never}
      {named(text(kit, name, { color: colors.label, size: 'footnote' })) as never}
      {text(kit, `${Math.round(face.pct)}%`, { color: numberInk(share, face.isQuiet), weight: 'semibold', size: 'footnote', isWhole: true }) as never}
      {detail ? (text(kit, detail, { color: colors.quiet, size: 'caption', isWhole: true }) as never) : null}
    </Box>
  ))
}

const jobLine = (kit: Kit, job: Job) =>
  inset(kit, [dot(kit, COLORS.good), grow(kit, text(kit, job.name, { color: inks().text, size: 'footnote' }), { paddingLeft: 'sm' })], { paddingTop: 0.2, paddingBottom: 0.2 })

/**
 * The pane above the prompt, and the small form of a minimised one: one card of as many lines as the place has rows, the most
 * urgent first. A widget is a glance: nothing in it opens.
 */
export const compactCard = (kit: Kit, alerts: AlertItem[], rows: number, isWidget: boolean) => {
  const { Box } = elementsOf(kit)
  const { drawing } = kit
  const still = <T extends Item>(item: T): T => (isWidget ? { ...item, more: null } : item)
  const lines = Math.max(1, Math.floor((rows * PX_PER_ROW - FRAME) / LINE))
  const isOneLine = kit.columns >= ONE_LINE
  const gauges = gaugeItems(kit).map(still)
  const words = wordsOf(gauges, isOneLine ? kit.px * 0.72 : kit.px + ROW_PX)
  const urgent = alerts.slice(0, Math.min(MOST_ALERTS, Math.max(0, lines - words.lines))).map(still)
  const hasState = isOneLine || lines - words.lines - urgent.length > 0
  const state = [statusPill(kit), ...statusNotes(kit, isOneLine ? kit.px * 0.14 : kit.px - 130, true)]
  const measures = (
    <Box key="gauges" alignItems="center" {...(isOneLine ? { flexShrink: 0 } : words.lines > 1 ? { flexWrap: 'wrap' } : { justifyContent: 'space-between' })}>
      {gauges.map((item, index) => gauge(kit, item, words.names[index] ?? '', words.details[index] ?? '', words.isTight)) as never}
    </Box>
  )
  const stateLine = (extra: unknown) => (
    <Box key="state-line" alignItems="center" gap="sm" paddingLeft="xs" {...(isOneLine ? {} : { paddingBottom: 0.3 })}>
      {state as never}
      <Box flexGrow={1} />
      {extra as never}
    </Box>
  )
  const top = isOneLine ? [stateLine(measures)] : [...(hasState ? [stateLine(null)] : []), ...(gauges.length > 0 ? [measures] : [])]
  let left = lines - top.length - (words.lines - 1) - urgent.length
  const opened = [...gauges, ...urgent].map(item => ({ ...item, more: item.more && left > 0 ? () => item.more!().slice(0, left + 1) : null }))
  const unfolded = details(kit, opened)
  if (unfolded.length > 0) left = 0
  const running = drawing.allJobs.filter(isRunning)
  const shown = running.length > left ? running.slice(0, Math.max(0, left - 1)) : running
  const hidden = running.length - shown.length
  return card(
    kit,
    'compact',
    [
      ...top,
      ...urgent.map(item => alertRow(kit, item, true)),
      ...unfolded,
      ...shown.map(job => jobLine(kit, job)),
      ...(hidden > 0 && left > 0
        ? [inset(kit, [cell(kit, 2.4, null), grow(kit, text(kit, tr().commands.moreRunning(hidden), { color: inks().quiet, size: 'footnote' }))], { paddingTop: 0.2, paddingBottom: 0.2 })]
        : []),
    ],
    { hasLight: drawing.isWave, air: 'xs' },
  )
}
