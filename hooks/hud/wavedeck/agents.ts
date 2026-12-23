import type { Codex, OutsideRun, ToolNote } from './types'
import type { Card, Deck } from './deck'
import type { HeadFace, JobFace } from './face'
import { TEXT, LABEL, QUIET, TRACK, CLAUDE, CODEX, GOOD, ICON, COLORS, lookOf, moon } from './look'
import { budget } from './bars'
import type { Grid } from './grid'
import { agoWord, isTooEarlyForPace, limitMore, limitNow, limitWords, passed, spanOf } from './limits'
import { clock, sign } from './live'
import { adds, amountOf, cut, dotted, fact, fittingPaths, flat, hhmm, lead, lengthOf, NAME_WIDTH, padTo, rowsOrNull, seg, tokens, took, widthOf } from './row'
import type { Columns, Ink, Item, Row } from './row'
import { modelName } from './session'
import { tr } from './text'

export type Tool = 'Claude' | 'Codex'

export type Job = {
  tool: Tool
  more: () => (Row | string)[]
  id: string
  name: string
  /** The name is a whole request, of any length: it is cut rather than taking the lanes' place. */
  isRequest: boolean
  depth: number
  state: 'running' | 'done' | 'failed' | 'stopped'
  startedAt: number
  endedAt: number | null
  contextTokens: number
  /** How full its context is, in percent; null where the size of it is not known. */
  contextPct: number | null
  /** The last thing a running one did; empty for one that is over or has done nothing yet. */
  doing: string
  /** The last of the runs under one parent closes the branch. */
  isLastChild: boolean
}

const MOST_AGENTS = 6
const MOST_ENDED_AGENTS = 3
const MOST_OUTSIDE_JOBS = 6
const DEEPEST_OUTSIDE_RUN = 4
const MINUTE = 60_000
const MINUTES_PER_DAY = 1440
const TOOLS_SHOWN = 5

/** Codex reports its limits only while it works, so a number can be old. */
const STALE_LIMIT_MS = 2 * 60_000

export const agentsShown = (cards: Card[]) => {
  const running = cards.filter(card => card.endedAt === null).sort((a, b) => b.spawnedAt - a.spawnedAt)
  const ended = cards
    .filter(card => card.endedAt !== null)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (b.endedAt ?? 0) - (a.endedAt ?? 0))
  const shown = [...running, ...ended.slice(0, MOST_ENDED_AGENTS)].slice(0, MOST_AGENTS)
  return { shown, hidden: cards.length - shown.length }
}

const cardState = (card: Card): Job['state'] => {
  if (card.endedAt === null) return 'running'
  return card.status === 'done' ? 'done' : 'failed'
}

/** An agent's part of every input token of the session; null before the session has any. */
const shareOf = (card: Card, sessionInput: number) =>
  sessionInput > 0 && card.sent > 0
    ? [fact(tr().agents.share, tr().agents.shareOf(Math.max(1, Math.round((card.sent * 100) / sessionInput))))]
    : []

const toolRows = (tools: ToolNote[]) =>
  tools
    .slice(-TOOLS_SHOWN)
    .map((tool): Row => [
      seg(`${tool.isError ? ICON.failed : ICON.step} `, tool.isError ? COLORS.bad : QUIET),
      seg(flat(tool.text), tool.isError ? COLORS.bad : LABEL),
    ])

/** As the log writes a call: `Edit src/cart.ts`. */
const doingOf = (tools: ToolNote[], isRunning: boolean) => (isRunning ? flat(tools[tools.length - 1]?.text ?? '').replace(' → ', ' ') : '')

export const jobOfCard = (card: Card, sessionInput = 0): Job => ({
  tool: 'Claude',
  id: card.id,
  name: flat(card.description || card.type || tr().agents.agent),
  isRequest: false,
  depth: 0,
  state: cardState(card),
  startedAt: card.spawnedAt,
  endedAt: card.endedAt,
  contextTokens: card.ctx,
  contextPct: null,
  doing: doingOf(card.tools, card.endedAt === null),
  isLastChild: false,
  more: () => {
    const words = tr().agents
    return [
      ...(card.description ? [card.description] : []),
      ...(card.type || card.model ? [fact(words.kind, tr().common.list([card.type, card.model ? modelName(card.model) : ''].filter(Boolean)))] : []),
      fact(words.started, words.startedWith(hhmm(card.spawnedAt), card.steps, card.out > 0 ? tokens(card.out) : '')),
      ...shareOf(card, sessionInput),
      ...toolRows(card.tools),
      ...(card.answer ? [card.answer] : []),
    ]
  },
})

const percentOf = (part: number, whole: number) => Math.round((part * 100) / whole)

const tokenFacts = (run: OutsideRun): Row[] => {
  const words = tr().agents
  return [
    ...(run.window > 0 && run.ctx > 0 ? [fact(words.context, words.contextOf(amountOf(run.ctx), amountOf(run.window), percentOf(run.ctx, run.window)))] : []),
    ...(run.sent > 0
      ? [
          fact(words.tokens, words.tokensOf(amountOf(run.sent), amountOf(run.out))),
          fact(tr().session.fromCache, `${percentOf(run.cached, run.sent)}%`),
        ]
      : []),
  ]
}

/** The task a run was given. In its first seconds the tool has not written it down yet; a record without one says only its folder. */
const runName = (run: OutsideRun) => {
  if (run.title) return flat(run.title)
  return run.status === 'running' && run.ctx === 0 ? tr().agents.starting : (run.cwd.split(/[\\/]/).pop() ?? '')
}

const jobOfRun = (run: OutsideRun, depth: number, tool: Tool): Job => ({
  tool,
  id: run.id,
  name: runName(run),
  isRequest: true,
  depth,
  state: run.status,
  startedAt: run.startedAt,
  endedAt: run.endedAt,
  contextTokens: run.ctx,
  contextPct: run.window > 0 && run.ctx > 0 ? Math.min(100, percentOf(run.ctx, run.window)) : null,
  doing: doingOf(run.tools, run.status === 'running'),
  isLastChild: false,
  more: () => {
    const words = tr().agents
    return [
      ...(run.title ? [run.title] : []),
      ...(run.model || run.effort ? [fact(words.model, tr().common.list([run.model, run.effort].filter(Boolean)))] : []),
      fact(words.started, hhmm(run.startedAt)),
      ...tokenFacts(run),
      ...(run.cwd ? [fact(words.folder, run.cwd)] : []),
      ...toolRows(run.tools),
      ...(run.answer ? [run.answer] : []),
    ]
  },
})

/** Marks the last child among the jobs that are shown: a list that leaves some out ends its branches earlier. */
export const withLastChildren = (jobs: Job[]): Job[] =>
  jobs.map((job, index) => {
    const next = jobs.slice(index + 1).find(other => other.depth <= job.depth)
    return { ...job, isLastChild: next === undefined || next.depth < job.depth }
  })

/** Another tool is on the pane while it works, and as long after as its work is still on the lanes: time to read what came of it. */
const IN_USE_MS = 10 * 60_000
export const runsInUse = (runs: OutsideRun[], now: number) =>
  runs.filter(run => run.status === 'running' || (run.endedAt !== null && now - run.endedAt < IN_USE_MS))

/** The runs of all tools in one list: what runs first, then what is over; a run's own runs stay under it. */
export const workOf = (jobs: Job[]): Job[] => {
  const families: Job[][] = []
  for (const job of jobs) {
    if (job.depth > 0 && families.length > 0) families[families.length - 1]!.push(job)
    else families.push([job])
  }
  const runs = (family: Job[]) => family.some(job => job.state === 'running')
  return [...families.filter(runs), ...families.filter(family => !runs(family))].flat()
}

export const jobsOfRuns = (runs: OutsideRun[], tool: Tool = 'Codex'): Job[] => {
  const isTop = (run: OutsideRun) => run.parent === null || !runs.some(other => other.id === run.parent)
  const jobsOf = (list: OutsideRun[], depth: number): Job[] =>
    [...list]
      .sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running') || b.startedAt - a.startedAt)
      .flatMap(run => [
        jobOfRun(run, depth, tool),
        ...(depth < DEEPEST_OUTSIDE_RUN
          ? jobsOf(
              runs.filter(child => child.parent === run.id),
              depth + 1,
            )
          : []),
      ])
  return withLastChildren(jobsOf(runs.filter(isTop), 0).slice(0, MOST_OUTSIDE_JOBS))
}

const SIGN_WIDTH = 3
const TIME_WIDTH = 7
const TOKENS_WIDTH = 7
/** Room for `50 min ago`, which stands there for what is over. */
const LEAST_LANE = 10
const AGO_LANE = 12
const WIDTH_FOR_LANES = 70
const KEPT_LANE = 14
const LONGEST_LANE = 48
const LONGEST_IDLE_NAME = 30
const LONGEST_REQUEST = 30

/** What a run does stands after its name, where the name leaves this much. */
const LEAST_DOING = 10
const LONGEST_DOING = 28
const DOING_GAP = 2

const LEAST_AXIS_MS = 10 * 60_000
const MOST_AXIS_MS = 60 * 60_000

/** The lanes reach back as far as what runs: work that was over before would squash them to dots, and says how long ago it was. */
export const axisStart = (jobs: Job[], now: number): number => {
  const begun = jobs.filter(job => job.state === 'running' && job.startedAt > 0).map(job => job.startedAt)
  return begun.length === 0 ? now : Math.max(now - MOST_AXIS_MS, Math.min(now - LEAST_AXIS_MS, ...begun))
}

export const hasLane = (job: Job, from: number) => job.startedAt > 0 && (job.endedAt === null || job.endedAt > from)
export const endedAgo = (job: Job, now: number) => {
  if (!job.endedAt) return ''
  const passed = now - job.endedAt
  return tr().agents.ago(passed < MINUTE ? `<${agoWord(MINUTE)}` : agoWord(passed))
}

/** In less than this the table would lose when a limit resets or how long it lasts: there each tool keeps its own rows. */
export const TABLE_FROM = 56

/** The column that says whose a run is, where the runs of all tools share a table: the names begin under the values of the other rows. */
const TOOL_WIDTH = NAME_WIDTH
export const toolInk = (tool: Tool): Ink => ({ Claude: CLAUDE, Codex: CODEX })[tool]

export type Table = { tool: number; lane: number; hasTokens: boolean; name: number; from: number }

/** Widths and the time span shared by both tables, so that their columns and lanes line up. A running agent's name is shown whole:
 * where it would be cut, the lane shrinks first and leaves, then the tokens do; the time stays. The lane takes what the name and
 * what the run does leave. */
export const tableOf = (jobs: Job[], now: number, width: number, hasTools = width >= TABLE_FROM): Table => {
  const nameLength = (job: Job) => Math.min(job.isRequest ? LONGEST_REQUEST : Infinity, widthOf(job.name)) + job.depth * 2
  const running = jobs.filter(job => job.state === 'running')
  const longestRunning = Math.max(...running.map(nameLength))
  const longestAny = Math.min(LONGEST_IDLE_NAME, Math.max(0, ...jobs.map(nameLength)))
  const wanted = Math.max(4, running.length > 0 ? longestRunning : longestAny)
  const tool = hasTools && jobs.some(job => job.tool !== 'Claude') ? TOOL_WIDTH : 0
  const doingLength = (job: Job) => (job.doing ? DOING_GAP + Math.min(LONGEST_DOING, widthOf(job.doing)) : 0)
  const wantedWithDoing = Math.max(wanted, ...running.map(job => nameLength(job) + doingLength(job)))
  const left = width - tool - SIGN_WIDTH - TIME_WIDTH - TOKENS_WIDTH - wantedWithDoing - 2
  // In a wide pane the lanes keep their room, and the longest name is cut: its details have it whole.
  const free = width >= WIDTH_FOR_LANES ? Math.max(KEPT_LANE, left) : left
  const from = axisStart(jobs, now)
  const lane = free < LEAST_LANE || jobs.length === 0 ? 0 : Math.min(from < now ? LONGEST_LANE : AGO_LANE, free)
  const hasTokens = lane > 0 || width - tool - SIGN_WIDTH - TIME_WIDTH - TOKENS_WIDTH >= wanted
  const name = Math.max(1, width - tool - SIGN_WIDTH - TIME_WIDTH - (hasTokens ? TOKENS_WIDTH : 0) - (lane > 0 ? lane + 2 : 0))
  return { tool, lane, hasTokens, name, from }
}

const stateOf = (state: Job['state']): { sign: string; color: Ink; signInk: Ink } =>
  ({
    running: { sign: ICON.running, color: GOOD, signInk: GOOD },
    done: { sign: ICON.done, color: QUIET, signInk: GOOD },
    failed: { sign: ICON.failed, color: COLORS.bad, signInk: COLORS.bad },
    stopped: { sign: ICON.stopped, color: QUIET, signInk: QUIET },
  })[state]

const laneOf = (job: Job, table: Table, now: number): Row => {
  if (table.lane === 0) return []
  if (!hasLane(job, table.from)) return [seg(endedAgo(job, now).padStart(table.lane), QUIET), seg('  ')]
  const { color } = stateOf(job.state)
  const span = Math.max(1, now - table.from)
  const start = Math.min(table.lane - 1, Math.floor(((Math.max(job.startedAt, table.from) - table.from) / span) * table.lane))
  const end = Math.min(table.lane, Math.max(start + 1, Math.ceil((((job.endedAt ?? now) - table.from) / span) * table.lane)))
  const still = [seg('─'.repeat(start), TRACK), seg('━'.repeat(end - start), color), seg('─'.repeat(table.lane - end), TRACK)].filter(
    cell => cell.text !== '',
  )
  if (job.state !== 'running') return [...still, seg('  ')]
  const props = { from: start, to: end, width: table.lane, color, light: TEXT, glyph: '━', look: lookOf() }
  return [{ live: 'lane', key: `lane-${job.id}`, width: table.lane, props, still }, seg('  ')]
}

const timeCell = (job: Job, now: number): Row[number] => {
  if (job.startedAt <= 0) return seg(' '.repeat(TIME_WIDTH))
  if (job.state === 'running') return clock(job.id, job.startedAt, now, TIME_WIDTH, TEXT)
  return seg(took((job.endedAt ?? now) - job.startedAt).padStart(TIME_WIDTH), QUIET)
}

/** The tokens, after the sign the session's own context has, where it is known how full this one is. */
const contextCell = ({ contextTokens, contextPct }: Job) => {
  const amount = contextTokens > 0 ? tokens(contextTokens) : ''
  return contextPct === null ? amount.padStart(TOKENS_WIDTH) : ` ${moon(contextPct)}${amount.padStart(TOKENS_WIDTH - 2)}`
}

export const jobItem = (job: Job, table: Table, now: number): Item => {
  const { sign: glyph, color, signInk } = stateOf(job.state)
  const isRunning = job.state === 'running'
  const branch = job.isLastChild ? ICON.child : ICON.childMid
  const indent = job.depth > 0 ? `${'  '.repeat(job.depth - 1)}${branch} ` : ''
  const stateSign = isRunning ? sign(job.id, glyph, signInk) : sign(`${job.id}-${job.state}`, glyph, signInk, 'flash')
  const shown = `${indent}${cut(job.name, table.name - widthOf(indent))}`
  const roomForDoing = table.name - widthOf(shown) - DOING_GAP
  const fits = (text: string) => widthOf(text) <= roomForDoing
  const doing = job.doing && roomForDoing >= LEAST_DOING ? cut(fittingPaths(job.doing, fits), roomForDoing) : ''
  const rest = table.name + 1 - widthOf(shown)
  // A run under another is of the same tool: its name there would only repeat.
  const whose = table.tool > 0 ? padTo(job.depth > 0 ? '' : job.tool, table.tool) : ''
  const row: Row = [
    stateSign,
    ...(whose ? [seg(` ${whose}`, isRunning ? toolInk(job.tool) : QUIET)] : []),
    seg(whose ? shown : ` ${shown}`, isRunning ? TEXT : color, isRunning),
    seg(padTo(doing ? `${' '.repeat(DOING_GAP)}${doing}` : '', rest), QUIET),
    ...laneOf(job, table, now),
    timeCell(job, now),
    ...(table.hasTokens ? [seg(contextCell(job), QUIET)] : []),
  ]
  // The title is no news where the row shows it whole.
  const more = job.more().filter(line => adds(row, lengthOf(row), [line]))
  const { id, name: whole, state, depth, startedAt, endedAt, contextTokens, contextPct } = job
  const face: JobFace = { kind: 'job', id, name: whole, state, depth, startedAt, endedAt, contextTokens, contextPct }
  return { key: `job-${id}`, row, more: rowsOrNull(more), face }
}

/** The limits of Codex, side by side. */
const limitRows = ({ limits, plan }: Codex, now: number, grid: Grid): Columns => {
  const items = limits.map((limit): Item => {
    const reading = limitNow(limit, now)
    const words = tr().agents
    const lengthMs = limit.minutes * 60_000
    const reported: Row[] = [
      ...(limit.at ? [fact(words.reported, words.ago(agoWord(now - limit.at)))] : []),
      ...(plan ? [fact(words.plan, plan)] : []),
    ]
    const key = `codex-${limit.minutes}`
    const mark = passed(reading.resetsAt, lengthMs, now)
    const isOld = limit.at !== undefined && now - limit.at > STALE_LIMIT_MS
    const said = (() => {
      if (reading.isReset) return { details: [seg(words.reset, QUIET)] }
      if (isOld) return { details: [seg(tr().session.asOf(hhmm(limit.at ?? now)), QUIET)] }
      return limitWords(reading.pct, reading.resetsAt, lengthMs, now, limit.at)
    })()
    const more = reading.isReset
      ? [fact(words.window, tr().limits.ended), ...reported]
      : [...limitMore(reading.pct, reading.resetsAt, lengthMs, now, limit.at), ...reported]
    return {
      key,
      ...budget(
        {
          key,
          icon: limit.minutes > MINUTES_PER_DAY ? 'days' : 'hours',
          name: spanOf(limit.minutes),
          pct: reading.pct,
          ...said,
          isQuiet: reading.isReset || isOld,
          isTooEarly: mark !== null && isTooEarlyForPace(mark),
          own: CODEX,
          mark,
        },
        grid,
      ),
      more: rowsOrNull(more),
    }
  })
  return { left: items.filter((_, index) => index % 2 === 0), right: items.filter((_, index) => index % 2 === 1) }
}

export const codexRows = (codex: Codex, now: number, grid: Grid) => limitRows(codex, now, grid)
const activityOf = (running: number): Row => [running > 0 ? seg(tr().common.running(running), GOOD) : seg(tr().agents.idle, QUIET)]

export const codexHead = (codex: Codex, running: number): HeadFace => {
  const said = [codex.model, codex.effort].filter(Boolean).map((word): Row => [seg(word, QUIET)])
  return { notes: [activityOf(running), ...said] }
}

export const codexState = (codex: Codex, running: number, room: number): Row => dotted(codexHead(codex, running).notes, room)
