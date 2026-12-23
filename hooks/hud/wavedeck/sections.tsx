import type { TestRun } from './types'
import { codexRows, codexState, jobItem, withLastChildren, TABLE_FROM } from './agents'
import type { Job } from './agents'
import { activity, logTrend, spanWord } from './charts'
import { TITLE } from './drawing'
import type { Head, Panel } from './drawing'
import { headRoom, inside, line } from './frame'
import { idleItem } from './idle'
import { ledgerItems, ledgerRows, MATRIX_FROM, matrixOf } from './ledger'
import type { LedgerItem } from './ledger'
import { machineItem, machineRows } from './machine'
import { checkItem, checksOf, testItem } from './results'
import { lastLogRows, logItems } from './log'
import { isLoose, pieces } from './pieces'
import { sessionRows, working } from './session'
import { CLAUDE, CODEX, COMPUTER, EDGE, GOOD, ICON, LABEL, lookOf, QUIET, TEXT, TRACK, TESTS } from './look'
import { dotted, fitRow, flat, isLive, lead, lengthOf, seg, wrap } from './row'
import type { Columns, Item, Row, Seg } from './row'
import { tr } from './text'
import { isLabelOnly } from './webview'

export type Name = 'deck' | 'agents' | 'codex' | 'tests' | 'computer' | 'log'

export type Section = Head & { name: Name; full: unknown[]; lean: unknown[]; rank: number; gap?: number; isLive: boolean }

type SectionSpec = {
  name: Name
  rank: number
  head: () => Head
  full: () => unknown[]
  lean: () => unknown[]
  /** What the first section needs at least. */
  rowsAbove?: number
  gap?: number
  isLive?: boolean
}

export const isRunningJob = (job: Job) => job.state === 'running'

const isOpen = (panel: Panel, item: Item | undefined) => item !== undefined && (item.block?.id ?? item.key) === panel.drawing.unfolded

/** The details of a block stand under its last row. */
const showsDetails = (panel: Panel, item: Item | undefined) => isOpen(panel, item) && (item?.block?.isLast ?? true)

/** Padded, so that the empty end of a row takes a press too. */
const pressed = (panel: Panel, item: Item, width: number) => {
  const { Box } = panel.drawing.elements
  const row = fitRow(item.row, width)
  const rest = width - lengthOf(row)
  const padded = rest > 0 ? [...row, seg(' '.repeat(rest), TEXT)] : row
  return <Box>{pieces(panel.drawing, padded, item.more ? item.key : '', item.more ? item.block?.id : '')}</Box>
}

/** Once per item, in the quiet frame colour. Where the padding is under two cells only the open row has one. None where the
 * row's name is its button (`isLabelOnly`). */
const pointer = (panel: Panel, item: Item | undefined): unknown => {
  if (!item?.more || item.block?.isFirst === false) return null
  const isItemOpen = isOpen(panel, item)
  const sign = isItemOpen ? ICON.opened : ICON.opens
  const { drawing } = panel
  // There the row's name is its button (`pieces`): no pointer.
  if (isLabelOnly(drawing)) return null
  if (!isItemOpen && panel.padding < 2) return null
  const { Text } = drawing.elements
  return <Text color={EDGE}>{sign}</Text>
}

export const unfold = (panel: Panel, key: string, row: Row, index: number, guide = '  │ ') => {
  const { drawing } = panel
  if (isLoose(drawing, 'reveal.tsx') || !('Client' in drawing.elements) || row.some(isLive)) return line(panel, [seg(guide, EDGE), ...row])
  const { Client } = drawing.elements
  const props = { row: '', parts: [seg(guide, EDGE), ...(row as Seg[])], delay: Math.min(index, 10), look: lookOf() }
  return inside(panel, <Client key={`more-${key}`} width={panel.innerWidth} height={1} props={props} module="./reveal.tsx" />)
}

const details = (panel: Panel, item: Item | undefined) => {
  if (!item?.more || !showsDetails(panel, item)) return []
  panel.hasOpenRow = true
  const rows = item
    .more()
    .flatMap(detail => (typeof detail === 'string' ? wrap(detail, panel.innerWidth - 4).map((text): Row => [seg(text, LABEL)]) : [detail]))
    .map((row, index) => unfold(panel, `${item.key}-${index}`, fitRow(row, panel.innerWidth - 4), index))
  if (rows.length <= panel.mostDetails) return rows
  const note = line(panel, [seg('  │ ', EDGE), seg(tr().sections.taller, QUIET)])
  return [...rows.slice(0, Math.max(0, panel.mostDetails - 1)), note].slice(0, panel.mostDetails)
}

export const rowOf = (panel: Panel, item: Item) => [
  inside(panel, pressed(panel, item, panel.innerWidth), pointer(panel, item)),
  ...details(panel, item),
]

export const columns = (panel: Panel, { left, right }: Columns): unknown[] => {
  const { Box, Text } = panel.drawing.elements
  const { isTwo, half } = panel.grid
  // With nothing at the right there is nothing to divide.
  if (!isTwo || right.length === 0) return [...left, ...right].flatMap(item => rowOf(panel, item))
  return Array.from({ length: Math.max(left.length, right.length) }, (_, index) => index).flatMap(index => {
    const [leftItem, rightItem] = [left[index], right[index]]
    return [
      inside(
        panel,
        <Box>
          <Box width={panel.innerWidth - half - 4} flexShrink={0} overflow="hidden">
            {leftItem ? pressed(panel, leftItem, half) : <Text> </Text>}
          </Box>
          <Text color={TRACK}>{' │'}</Text>
          {(pointer(panel, rightItem) ?? <Text> </Text>) as never}
          <Text> </Text>
          <Box width={half} flexShrink={0} overflow="hidden">
            {rightItem ? pressed(panel, rightItem, half) : <Text> </Text>}
          </Box>
        </Box>,
        pointer(panel, leftItem),
      ),
      ...details(panel, leftItem),
      ...details(panel, rightItem),
    ]
  })
}

const LEAST_DETAILS = 2
/** The section's own heading, the bottom line and the headings of the agents and of the other tools. */
const ROWS_AROUND_OPEN = 4

const rowsWithin = (panel: Panel, mostDetails: number, build: () => unknown[]) => {
  panel.mostDetails = mostDetails
  panel.hasOpenRow = false
  const rows = build()
  panel.mostDetails = Infinity
  return { rows, hasOpenRow: panel.hasOpenRow }
}

/** The lean rows of a section with an open row hold that row and as many of its details as leave room for what runs. */
const leanWithOpen = (panel: Panel, { full, lean, rowsAbove = 0 }: SectionSpec) => {
  const closed = rowsWithin(panel, 0, lean)
  const build = closed.hasOpenRow ? lean : full
  const { rows } = closed.hasOpenRow ? closed : rowsWithin(panel, 0, full)
  const roomForDetails = panel.drawing.room - rows.length - rowsAbove - ROWS_AROUND_OPEN
  return rowsWithin(panel, Math.max(LEAST_DETAILS, roomForDetails), build).rows
}

/** What the person opened gives way last but for the first section. */
const RANK_OF_OPEN = 1.5

const sectionOf = (panel: Panel, spec: SectionSpec): Section => {
  const { name, rank, head, gap = 0, isLive = false } = spec
  const full = rowsWithin(panel, Infinity, spec.full)
  const lean = full.hasOpenRow ? leanWithOpen(panel, spec) : spec.lean()
  const ownRank = full.hasOpenRow ? Math.min(rank, RANK_OF_OPEN) : rank
  return { ...head(), name, rank: ownRank, full: full.rows, lean, isLive, ...(gap > 0 ? { gap } : {}) }
}

export const jobRows = (panel: Panel, job: Job) => rowOf(panel, jobItem(job, panel.table, panel.drawing.now))

const runningJobRows = (panel: Panel, jobs: Job[]) => withLastChildren(jobs.filter(isRunningJob)).flatMap(job => jobRows(panel, job))

/** The lanes are an axis without numbers, so the first table that has them says how long it is. */
const axis = (panel: Panel, isShown: boolean): Row[] =>
  isShown && panel.table.lane > 0 && panel.table.from < panel.drawing.now ? [[seg(tr().sections.last(spanWord(panel.table, panel.drawing.now)), QUIET)]] : []

/** On a surface of labels a row's name is its button, so there the limits stay rows with a name of their own. */
export const hasTable = ({ innerWidth, drawing }: Pick<Panel, 'innerWidth' | 'drawing'>) => innerWidth >= TABLE_FROM && !isLabelOnly(drawing)

/** The gauges have a table of their own: here stand the facts. */
const factsOf = ({ left, right }: Columns): Columns => {
  const cost = left.filter(item => item.face?.kind !== 'gauge')
  return { left: right, right: cost }
}

/** A tool in a row, its windows in two columns; the details of either unfold under the row. */
const matrix = (panel: Panel, items: LedgerItem[]): unknown[] | null => {
  const { Box, Text } = panel.drawing.elements
  const made = matrixOf(items, panel.innerWidth)
  if (!made) return null
  const { widths, head, rows, long } = made
  return [
    ...long.flatMap(item => rowOf(panel, item)),
    ...(head.length > 0 ? [line(panel, head)] : []),
    ...rows.flatMap(({ left, right }) => [
      inside(
        panel,
        <Box>
          <Box width={widths[0]} flexShrink={0} overflow="hidden">{left ? pressed(panel, left, widths[0]) : <Text> </Text>}</Box>
          <Text> </Text>
          {(pointer(panel, right ?? undefined) ?? <Text> </Text>) as never}
          <Text> </Text>
          <Box width={widths[1]} flexShrink={0} overflow="hidden">{right ? pressed(panel, right, widths[1]) : <Text> </Text>}</Box>
        </Box>,
        pointer(panel, left ?? undefined),
      ),
      ...details(panel, left ?? undefined),
      ...details(panel, right ?? undefined),
    ]),
  ]
}

const deckSection = (panel: Panel): Section => {
  const { drawing, grid } = panel
  const { deck, snap, now } = drawing
  const partOf = (isShort: boolean) => (hasTable(panel) ? factsOf : (all: Columns) => all)(sessionRows(deck, snap, now, grid, isShort))
  const rows = partOf(false)
  const gauges = hasTable(panel) ? ledgerItems(drawing, grid) : []
  const ledger = () => {
    if (gauges.length === 0) return []
    return (panel.innerWidth >= MATRIX_FROM ? matrix(panel, gauges) : null) ?? ledgerRows(gauges, panel.innerWidth).flatMap(item => rowOf(panel, item))
  }
  const idle = idleItem(drawing, panel.innerWidth)
  const idleRow = () => (idle ? rowOf(panel, idle) : [])
  const gap = gauges.length > 0 ? [line(panel, [seg(' ')])] : []
  // Where a column is the shorter, calm checks take its free cell; one that asked or was denied needs the whole row for its words.
  const isCalm = checksOf(deck).ask + checksOf(deck).deny === 0
  const isBeside = hasTable(panel) && isCalm && grid.isTwo && rows.right.length < rows.left.length
  const strip = checkItem(deck, isBeside ? grid.half : panel.innerWidth, grid)
  const session: Columns = isBeside && strip ? { ...rows, right: [...rows.right, strip] } : rows
  const extra: Item[] = strip && !isBeside ? [strip] : []
  const short: Columns = {
    left: hasTable(panel) ? (grid.isTwo ? partOf(true).left : []) : session.left.slice(0, 3),
    right: [],
  }
  const alertRows = () => panel.alerts.flatMap(item => rowOf(panel, item))
  return sectionOf(panel, {
    name: 'deck',
    rank: 1,
    head: () => ({ title: TITLE, icon: ICON.wavedeck, color: CLAUDE, right: working(deck, now, headRoom(panel, TITLE)) }),
    full: () => [...alertRows(), ...ledger(), ...(hasTable(panel) ? idleRow() : []), ...gap, ...columns(panel, session), ...(hasTable(panel) ? [] : idleRow()), ...extra.flatMap(item => rowOf(panel, item))],
    lean: () => [...alertRows(), ...ledger(), ...columns(panel, short), ...(strip && checksOf(deck).ask > 0 ? rowOf(panel, strip) : [])],
    gap: alertRows().length,
  })
}

const agentsSection = (panel: Panel, rowsAbove: number): Section => {
  const { drawing } = panel
  const loops = drawing.deck.loops.filter(loop => !loop.isDone).length
  const work = hasTable(panel) ? drawing.allJobs : drawing.jobs
  const running = work.filter(isRunningJob).length
  const words = tr().sections
  const notes: Row[] = [
    ...(running > 0 || !hasTable(panel) ? [[seg(tr().common.running(running), running > 0 ? GOOD : QUIET)]] : []),
    ...(loops > 0 ? [[seg(words.loops(loops), QUIET)]] : []),
    ...(drawing.hidden > 0 ? [[seg(words.earlier(drawing.hidden), QUIET)]] : []),
    ...axis(panel, work.length > 0),
  ]
  // Whose agents they are, where the heading has room for that without losing a word of its right part.
  const long = work.some(job => job.tool !== 'Claude') ? words.work : words.claudeAgents
  const title = lengthOf(dotted(notes, headRoom(panel, long))) === lengthOf(dotted(notes, headRoom(panel, words.agents))) ? long : words.agents
  return sectionOf(panel, {
    name: 'agents',
    rank: 2,
    isLive: running > 0,
    head: () => ({ title, icon: ICON.agents, color: CLAUDE, right: dotted(notes, headRoom(panel, title)) }),
    full: () => work.flatMap(job => jobRows(panel, job)),
    lean: () => runningJobRows(panel, work),
    rowsAbove,
  })
}

const codexSection = (panel: Panel, rowsAbove: number): Section | null => {
  const { drawing } = panel
  const codex = drawing.snap?.codex ?? null
  // With the table its limits stand there and its runs with all the work.
  if (!codex || hasTable(panel)) return null
  const limits = () => columns(panel, codexRows(codex, drawing.now, panel.grid))
  const runningCount = drawing.codexJobs.filter(isRunningJob).length
  const room = headRoom(panel, 'Codex')
  const state = dotted([codexState(codex, runningCount, room), ...axis(panel, drawing.jobs.length === 0 && drawing.codexJobs.length > 0)], room)
  return sectionOf(panel, {
    name: 'codex',
    rank: 3,
    isLive: runningCount > 0,
    head: () => ({ title: 'Codex', icon: ICON.codex, color: CODEX, right: state }),
    full: () => [...limits(), ...drawing.codexJobs.flatMap(job => jobRows(panel, job))],
    lean: () => [...limits(), ...runningJobRows(panel, drawing.codexJobs)],
    rowsAbove,
  })
}

const testsSection = (panel: Panel, rowsAbove: number): Section | null => {
  const { drawing } = panel
  if (drawing.runs.length === 0) return null
  const tests = (list: TestRun[]) => list.flatMap(run => rowOf(panel, testItem(run, drawing.now, panel.innerWidth, drawing.runs)))
  return sectionOf(panel, {
    name: 'tests',
    rank: 5,
    head: () => ({ title: tr().sections.tests, icon: ICON.tests, color: TESTS, right: [] }),
    full: () => tests(drawing.runs),
    lean: () => tests(drawing.runs.slice(0, 1)),
    rowsAbove,
  })
}

const computerSection = (panel: Panel, rowsAbove: number): Section => {
  const { snap } = panel.drawing
  // A computer that could not be read is no alert: one quiet line, here.
  const words = tr().sections
  const failed = snap?.error ? [line(panel, [...lead(ICON.computer, words.noReading, QUIET), seg(flat(snap.error), QUIET)])] : []
  return sectionOf(panel, {
    name: 'computer',
    rank: 6,
    head: () => ({ title: words.computer, icon: ICON.computer, color: COMPUTER, right: [] }),
    full: () => {
      if (!snap) return [line(panel, [seg(words.readingComputer, QUIET)])]
      return [...columns(panel, machineRows(snap, panel.grid)), ...failed]
    },
    lean: () => (snap ? [...rowOf(panel, machineItem(snap, panel.innerWidth)), ...failed] : []),
    rowsAbove,
  })
}

const WIDTH_FOR_ACTIVITY = 50

const logHeadRight = (panel: Panel, viewed: string | null): Row => {
  if (viewed) return [seg(tr().sections.thisAgent, LABEL)]
  if (panel.width < WIDTH_FOR_ACTIVITY) return []
  const { drawing } = panel
  return activity(logTrend(drawing.snap?.trend?.log, drawing.deck.log, drawing.now), drawing.now)
}

/** The log takes the rows that are left, three at least. */
const logSection = (panel: Panel, entries: Item[], rowsAbove: number): Section => {
  const viewed = panel.drawing.render.props.view?.agentId ?? null
  return sectionOf(panel, {
    name: 'log',
    rank: 7,
    head: () => ({ title: tr().sections.log, icon: ICON.log, color: TESTS, right: logHeadRight(panel, viewed) }),
    full: () => lastLogRows(entries, 3).flatMap(item => rowOf(panel, item)),
    lean: () => [],
    rowsAbove,
  })
}

export const sectionsOf = (panel: Panel, names: Name[]) => {
  const { drawing } = panel
  const viewed = drawing.render.props.view?.agentId ?? null
  const entries = logItems(viewed ? drawing.deck.log.filter(entry => entry.agentId === viewed) : drawing.deck.log, panel.innerWidth)
  const deck = names.includes('deck') ? deckSection(panel) : null
  const rowsAbove = deck ? deck.lean.length + 1 : 0
  const builders: [Name, () => Section | null][] = [
    ['deck', () => deck],
    ['agents', () => agentsSection(panel, rowsAbove)],
    ['codex', () => codexSection(panel, rowsAbove)],
    ['tests', () => testsSection(panel, rowsAbove)],
    ['computer', () => computerSection(panel, rowsAbove)],
    ['log', () => logSection(panel, entries, rowsAbove)],
  ]
  const sections = builders.flatMap(([name, build]) => (names.includes(name) ? (build() ?? []) : []))
  return { sections, entries }
}
