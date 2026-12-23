import type { Drawing } from './drawing'
import { everyLimit } from './everyLimit'
import type { LimitItem } from './everyLimit'
import type { GaugeFace } from './face'
import type { Grid } from './grid'
import { gaugeBar, gaugeInk, hasAlarm, percentInk } from './bars'
import { CLAUDE, COLORS, ICON, LABEL, QUIET, moon } from './look'
import { DETAILS_WIDTH, lengthOf, NAME_WIDTH, padTo, seg, WHOLE_WIDTH, widthOf } from './row'
import type { Ink, Item, Row } from './row'
import { contextItem } from './session'

/** A gauge of the one table: whose it is stands in a column of its own, said once for the rows of one tool. */
export type LedgerItem = LimitItem & { tool: string; toolInk: Ink; isFirst: boolean }

export const ledgerItems = (drawing: Drawing, grid: Grid): LedgerItem[] => {
  const context = contextItem(drawing.deck, grid, drawing.snap?.trend) as LimitItem | null
  const tools = everyLimit(drawing, grid)
  const [first] = tools
  const withContext = first?.tool === 'Claude' || !context ? tools : [{ tool: 'Claude', ink: CLAUDE, items: [] }, ...tools]
  return withContext.flatMap(({ tool, ink, items }) => {
    const all = tool === 'Claude' && context ? [context, ...items] : items
    return all.map((item, index) => ({ ...item, tool, toolInk: ink, isFirst: index === 0 }))
  })
}

/** A bar this long still reads well: where it is left so, the words beside it are whole. */
const ROOMY_BAR = 8

const wordsOf = (face: GaugeFace, isWhole: boolean): Row => (isWhole && face.whole) || face.detail

/** The column of the words. Its width is that of the longest there can be, so that no bar moves when a forecast comes. */
const columnFor = (faces: GaugeFace[], barBeside: (column: number) => number) => {
  const widthOfWords = (isWhole: boolean) =>
    Math.max(isWhole ? WHOLE_WIDTH : DETAILS_WIDTH, ...faces.map(face => lengthOf(wordsOf(face, isWhole)))) + 2
  const isWhole = barBeside(widthOfWords(true)) >= ROOMY_BAR
  return { isWhole, detail: widthOfWords(isWhole) }
}

const LEAST_BAR = 5
const PERCENT = 5
const SIGN = 2

export const ledgerRows = (items: LedgerItem[], width: number): Item[] => {
  const name = Math.max(...items.map(item => widthOf(item.face.name))) + 2
  // What follows begins under the values of the other rows.
  const tool = Math.max(NAME_WIDTH, ...items.map(item => widthOf(item.tool) + 1))
  const room = width - SIGN - tool - name - PERCENT
  const { isWhole, detail } = columnFor(items.map(item => item.face), column => room - column)
  const hasDetail = room - detail >= LEAST_BAR
  const bar = room - (hasDetail ? detail : 0)
  return items.map((item): Item => {
    const { face } = item
    const sign = hasAlarm(face) ? ICON.alert : face.icon === 'context' ? moon(face.pct) : ICON[face.icon as 'hours']
    const row: Row = [
      seg(`${sign} `, gaugeInk(face)),
      seg(padTo(item.isFirst ? item.tool : '', tool), item.toolInk, true),
      seg(padTo(face.name, name), LABEL),
      ...(bar >= LEAST_BAR ? [gaugeBar(item.key, face, bar)] : []),
      seg(`${Math.round(face.pct)}%`.padStart(PERCENT), percentInk(face), true),
      ...(hasDetail ? [seg('  '), ...wordsOf(face, isWhole)] : []),
    ]
    return { ...item, row }
  })
}

/** Above the prompt, where only Claude's limits have their place: the fullest one of another tool that is yellow.
 * A red one is an alert. */
export const limitElsewhere = (drawing: Drawing, grid: Grid, width: number): Item[] => {
  const yellow = ledgerItems(drawing, grid).filter(item => item.tool !== 'Claude' && gaugeInk(item.face) === COLORS.warn)
  const [fullest] = yellow.sort((a, b) => b.face.pct - a.face.pct)
  return fullest ? ledgerRows([{ ...fullest, isFirst: true }], width) : []
}

/** From this width the two windows of a tool stand in one row: each tool is a row, each window a column. */
export const MATRIX_FROM = 72
/** Between the columns: the divider's place, with the pointer of the right one. */
export const MATRIX_GAP = 3
const CELL = 6
const LEAST_MATRIX_BAR = 5

export type MatrixRow = { left: Item | null; right: Item | null }
export type Matrix = { widths: [number, number]; head: Row; rows: MatrixRow[]; long: Item[] }

/** The limits with a window each: 5 hours under 5 hours, 7 days under 7 days. What has no window is a long row over them.
 *  Null where two columns leave the bars no room. */
export const matrixOf = (items: LedgerItem[], width: number): Matrix | null => {
  const windows = items.filter(item => item.face.icon === 'hours' || item.face.icon === 'days')
  const others = items.filter(item => !windows.includes(item))
  const tools = [...new Set(windows.map(item => item.tool))]
  const tool = Math.max(NAME_WIDTH, ...tools.map(name => widthOf(name) + 1), ...others.map(item => widthOf(item.face.name) + 1))
  const barBeside = (column: number) => Math.floor((width - SIGN - tool - MATRIX_GAP - 2 * (CELL + column)) / 2)
  const { isWhole, detail } = columnFor(windows.map(item => item.face), barBeside)
  const bar = barBeside(detail)
  if (bar < LEAST_MATRIX_BAR) return null
  const cell = bar + CELL + detail
  const numberOf = (face: GaugeFace): Row => [
    seg(hasAlarm(face) ? ` ${ICON.alert}` : '  ', gaugeInk(face)),
    seg(`${Math.round(face.pct)}%`.padStart(CELL - 2), percentInk(face), true),
  ]
  const cellOf = ({ key, face }: LedgerItem): Row => [gaugeBar(key, face, bar), ...numberOf(face), seg('  '), ...wordsOf(face, isWhole)]
  const rows = tools.map((name): MatrixRow => {
    const own = windows.filter(item => item.tool === name)
    const [hours, days] = [own.find(item => item.face.icon === 'hours'), own.find(item => item.face.icon === 'days')]
    const lead = seg(padTo(`  ${name}`, SIGN + tool), own[0]!.toolInk, true)
    return {
      left: { ...(hours ?? { key: `no-hours-${name}`, more: null }), row: [lead, ...(hours ? cellOf(hours) : [])] },
      right: days ? { ...days, row: cellOf(days) } : null,
    }
  })
  const long = others.map((item): Item => {
    const { face } = item
    const words = wordsOf(face, isWhole)
    const end = Math.max(detail, lengthOf(words) + 2)
    return {
      ...item,
      row: [
        seg(`${face.icon === 'context' ? moon(face.pct) : ICON.cost} `, gaugeInk(face)),
        seg(padTo(face.name, tool), LABEL),
        gaugeBar(item.key, face, Math.max(LEAST_MATRIX_BAR, width - SIGN - tool - CELL - end)),
        ...numberOf(face),
        seg('  '),
        ...words,
      ],
    }
  })
  const nameOf = (icon: string) => windows.find(item => item.face.icon === icon)?.face.name ?? ''
  const head: Row = windows.length === 0 ? [] : [seg(padTo('', SIGN + tool) + padTo(nameOf('hours'), cell + MATRIX_GAP) + nameOf('days'), QUIET)]
  return { widths: [SIGN + tool + cell, cell], head, rows, long }
}
