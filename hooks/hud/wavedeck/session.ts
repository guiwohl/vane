import type { Snap, Spent, Trend } from './types'
import type { Deck } from './deck'
import type { StatusFace } from './face'
import { TEXT, LABEL, QUIET, CLAUDE, GOOD, ICON, COLORS } from './look'
import { budget, pairOf } from './bars'
import type { Grid } from './grid'
import { cacheShare, contextFill, waitWords } from './core'
import { agoWord, HOUR, isTooEarlyForPace, limitLabel, limitMore, limitName, limitNow, limitWords, passed, recentFact, SPEND } from './limits'
import { clock, sign } from './live'
import {
  amountOf,
  cut,
  dotted,
  fact,
  flat,
  hhmm,
  lead,
  LEAD_WIDTH,
  lengthOf,
  moreOf,
  padTo,
  present,
  RED_FROM,
  rowsOrNull,
  seg,
  tokens,
  took,
  usd,
  widthOf,
} from './row'
import type { Columns, Item, Row } from './row'
import { tr } from './text'

export const modelName = (id: string) => {
  const match = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/i.exec(id)
  const [, family, major, minor] = match ?? []
  if (!family) return id
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}`
}

/** What the heading says beside the state, each in a piece of its own; a piece with nothing to say is empty. */
const notesOf = (deck: Deck, isShort: boolean) => {
  const { isRunning } = deck.main
  const words = tr().session
  const turn = isRunning ? deck.turn : deck.receipt
  const receipt = isRunning ? null : deck.receipt
  // The main thread rests, but agents in the background may not: idle alone would say all is still.
  const agents = isRunning ? 0 : deck.agents.filter(card => card.status === 'running').length
  return {
    background: agents > 0 ? [[seg(isShort ? words.running(agents) : words.agentsRunning(agents), TEXT)]] : [],
    last: receipt ? [[seg(words.lastTurnTook(took(receipt.durationMs)), QUIET)]] : [],
    failed: turn && turn.errors > 0 ? [[seg(isShort ? words.failed(turn.errors) : words.failedCalls(turn.errors), COLORS.bad)]] : [],
    edits: turn && turn.edits > 0 ? [[seg(words.edits(turn.edits), QUIET)]] : [],
    cost: receipt?.costDelta ? [[seg(`+${usd(receipt.costDelta)}`, QUIET)]] : [],
  }
}

/** The state of the main thread and its colour. While the session waits on the person it says so in the colour of a warning. */
const stateOf = (deck: Deck, isShort: boolean): Omit<StatusFace, 'notes'> => {
  const { waiting, isRunning } = deck.main
  const words = tr().session
  if (waiting) return { state: 'waiting', word: isShort ? words.waits : words.waitsForYou, ink: COLORS.warn, since: waiting.since }
  if (!isRunning) return { state: 'idle', word: words.idle, ink: QUIET, since: null }
  return { state: 'working', word: words.working, ink: GOOD, since: deck.turn.startedAt > 0 ? deck.turn.startedAt : null }
}

const waitNote = (waiting: NonNullable<Deck['main']['waiting']>): Row => [seg(waitWords(waiting.on).short, TEXT)]

/** What the heading says, for a surface that draws it: the words in the order of their weight. */
export const statusOf = (deck: Deck, _now: number): StatusFace => {
  const { background, last, failed, edits, cost } = notesOf(deck, false)
  const { waiting } = deck.main
  return { ...stateOf(deck, false), notes: waiting ? [waitNote(waiting)] : [...failed, ...background, ...edits, ...last, ...cost] }
}

/** `isBare` leaves the sign and the time alone: the narrowest pane still says by them, and by their colour, who waits for whom. */
const turnHeading = (deck: Deck, now: number, isShort: boolean, isBare = false): Row[] => {
  const { state, word, ink, since } = stateOf(deck, isShort)
  if (state === 'idle') {
    if (isBare) return [[seg(ICON.idle, ink)]]
    const { background, last, failed, edits, cost } = notesOf(deck, isShort)
    return [[seg(`${ICON.idle} ${word}`, ink)], ...background, ...last, ...failed, ...edits, ...cost]
  }
  const key = state === 'waiting' ? 'wait' : 'turn'
  const time: Row = since !== null ? [seg(' '), clock(key, since, now, took(now - since + 60_000).length, ink)] : []
  const mark = sign(key, state === 'waiting' ? ICON.pending : ICON.running, ink)
  if (isBare) return [[mark, ...time]]
  const head: Row = [mark, seg(' '), seg(word, ink, state === 'working'), ...time]
  if (deck.main.waiting) return [head, waitNote(deck.main.waiting)]
  const { failed, edits } = notesOf(deck, isShort)
  return [head, ...failed, ...edits]
}

export const working = (deck: Deck, now: number, room: number): Row => {
  const full = dotted(turnHeading(deck, now, false), room)
  if (lengthOf(full) >= lengthOf(dotted(turnHeading(deck, now, false), 999))) return full
  const short = dotted(turnHeading(deck, now, true), room)
  return short.length > 0 ? short : dotted(turnHeading(deck, now, true, true), room)
}

/** The gauge of the context: the percent is of the window, the colour follows the fill at which Claude Code compacts by itself. */
export const contextOf = (deck: Deck) => {
  const { pct, window } = contextFill(deck.usage)
  const used = deck.usage.tokens
  if (used === null || pct === null) return null
  const compactAt = deck.usage.compactAt !== null && deck.usage.compactAt > 0 ? deck.usage.compactAt : null
  const badFrom = compactAt ? (compactAt / window) * 100 : RED_FROM
  return { used, room: window, pct, compactAt, badFrom, warnFrom: badFrom - 10 }
}

export const minutesLeft = (trend: Trend | undefined, goal: number): number | null => {
  const first = trend?.context[0]
  const last = trend?.context[trend.context.length - 1]
  if (!first || !last || last.at - first.at < 180_000 || last.tokens <= first.tokens) return null
  return Math.max(0, ((goal - last.tokens) / (last.tokens - first.tokens)) * (last.at - first.at)) / 60_000
}

const timeWord = (minutes: number) => (minutes < 60 ? tr().limits.minutes(Math.round(minutes)) : tr().limits.hours(Math.round(minutes / 60)))

export const paceFact = (minutes: number | null, verb: 'compacts' | 'full'): Row[] => {
  if (minutes === null || minutes >= 600) return []
  const words = tr().session
  return [fact(words.atThisPace, verb === 'compacts' ? words.compactsIn(timeWord(minutes)) : words.fullIn(timeWord(minutes)))]
}

const MOST_PARTS = 5
const PART_NAME_WIDTH = 13

/** What fills the context, the biggest first, the rest summed: the breakdown estimates it, so it says so. */
const partsFacts = (usage: Deck['usage'], room: number): (Row | string)[] => {
  const { parts } = usage
  if (parts.length === 0) return []
  const shown = parts.slice(0, MOST_PARTS)
  const rest = parts.slice(MOST_PARTS).reduce((sum, part) => sum + part.tokens, 0)
  const share = (amount: number) => (room > 0 ? `  ${Math.round((amount * 100) / room)}%` : '')
  const words = tr().session
  const lines = [...shown.map(part => ({ name: part.name, tokens: part.tokens })), ...(rest > 0 ? [{ name: words.theRest, tokens: rest }] : [])]
  return [words.whatFillsIt, ...lines.map(line => fact(cut(line.name, PART_NAME_WIDTH), `${tokens(line.tokens)}${share(line.tokens)}`))]
}

const compactedFact = (usage: Deck['usage']): Row[] => {
  if (usage.compactions <= 0) return []
  const words = tr().session
  const last = usage.lastCompactAt ? hhmm(usage.lastCompactAt) : null
  return [fact(words.compacted, words.compactedTimes(usage.compactions, usage.isCompactEstimate, last))]
}

/** Later than this the forecast of the compaction says little. */
const SOON_FULL_MINUTES = 90

export const contextItem = (deck: Deck, grid: Grid, trend?: Trend): Item | null => {
  const context = contextOf(deck)
  if (!context) return null
  const { used, room, compactAt } = context
  const left = minutesLeft(trend, compactAt ?? room)
  const words = tr().session
  const amounts = pairOf(tokens(used), tokens(room))
  const isSoonFull = left !== null && left >= 1 && left <= SOON_FULL_MINUTES
  const spaceFacts = compactAt
    ? [fact(words.compactsAt, tokens(compactAt)), fact(words.toCompaction, tokens(Math.max(0, compactAt - used)))]
    : [fact(words.free, words.freeTokens(tokens(Math.max(0, room - used))))]
  return {
    key: 'context',
    ...budget(
      {
        key: 'context',
        icon: 'context',
        name: words.context,
        pct: context.pct,
        details: amounts,
        ...(isSoonFull ? { whole: [...amounts, seg(` ≈${timeWord(left)}`, LABEL)] } : {}),
        own: CLAUDE,
        warn: context.warnFrom,
        bad: context.badFrom,
      },
      grid,
    ),
    more: () => [
      ...spaceFacts,
      ...paceFact(left, compactAt ? 'compacts' : 'full'),
      ...(room < deck.usage.window ? [fact(words.modelWindow, tokens(deck.usage.window))] : []),
      ...compactedFact(deck.usage),
      ...partsFacts(deck.usage, room),
    ],
  }
}

type Place = NonNullable<Snap['place']>

export const isDirty = (place: Place) => (place.changed ?? 0) > 0

const newWord = (changed: number, newFiles: number) => (changed > 0 ? tr().session.new : tr().session.newFiles(newFiles))

const moreLine = (all: number, shown: number): string[] => (all > shown ? [tr().session.andMore(all - shown)] : [])

export const gitItem = (place: Place, room: number): Item | null => {
  if (!place.branch || place.changed === null) return null
  const ahead = place.ahead ?? 0
  const words = tr().session
  const parts = [
    { amount: place.changed, sign: ICON.changed, word: words.changed },
    { amount: place.new, sign: ICON.fresh, word: newWord(place.changed, place.new) },
    { amount: ahead, sign: ICON.push, word: words.toPush },
    { amount: place.behind, sign: ICON.pull, word: words.toPull },
  ].filter(part => part.amount > 0)
  const worded = dotted(
    parts.map(part => [seg(String(part.amount), TEXT), seg(` ${part.word}`, QUIET)]),
    Infinity,
  )
  const signed = parts.flatMap((part, i): Row => [seg(`${i > 0 ? '  ' : ''}${part.sign}`, QUIET), seg(String(part.amount), TEXT)])
  const summary = words.uncommitted(place.changed, place.new)
  const uncommitted =
    place.files.length > 0
      ? [
          fact(words.notCommitted, summary),
          ...place.files.map(file => `· ${file}`),
          ...moreLine(place.changed + place.new, place.files.length),
        ]
      : []
  const unpushed =
    place.toPush.length > 0
      ? [fact(words.toPushFact, words.commits(ahead)), ...place.toPush.map(commit => `· ${commit}`), ...moreLine(ahead, place.toPush.length)]
      : []
  const lines: (Row | string)[] = [...uncommitted, ...unpushed, ...(ahead > 0 && place.upstream ? [fact(words.pushesTo, place.upstream)] : [])]
  const clean = place.ahead === null ? words.allCommitted : words.allPushed
  const whole = parts.length === 0 ? [seg(clean, QUIET)] : worded
  const summaryRow = parts.length === 0 || lengthOf(worded) <= room ? whole : signed
  return {
    key: 'git',
    row: [...lead(ICON.git, words.git), ...summaryRow],
    more: rowsOrNull(lines),
    face: { kind: 'fact', icon: 'git', name: words.git, value: whole },
  }
}

/** Limits come with each response of this session; past this, other sessions may have used more meanwhile. */
const STALE_LIMITS_MS = 10 * 60_000

const limitIcon = (name: string, lengthMs: number) => {
  if (name === SPEND) return 'cost'
  return lengthMs > 24 * HOUR ? 'days' : 'hours'
}

/** `lengthMs` 0: a window of no known length, the gateway's spend limit, with no pace to measure. */
const limitItem = (deck: Deck, grid: Grid, now: number, name: string, lengthMs: number): Item | null => {
  const limit = deck.usage.limits.find(candidate => limitName(candidate.kind) === name)
  if (!limit) return null
  const key = `claude-${name}`
  const reading = limitNow(limit, now)
  const { limitsAt } = deck.usage
  const isStale = limitsAt !== null && now - limitsAt > STALE_LIMITS_MS
  const words = tr().session
  const asOf = isStale ? [fact(words.reading, words.readingAt(hhmm(limitsAt), agoWord(now - limitsAt)))] : []
  const trail = deck.usage.limitTrail[limit.kind] ?? []
  const pace = lengthMs > 0 ? recentFact(trail, reading.pct, reading.resetsAt, now) : []
  const note = name === SPEND ? [words.spendNote] : []
  const lines = reading.isReset ? [fact(words.window, tr().limits.ended)] : [...limitMore(reading.pct, reading.resetsAt, lengthMs, now), ...pace]
  const mark = lengthMs > 0 ? passed(reading.resetsAt, lengthMs, now) : null
  const said = (() => {
    if (reading.isReset) return { details: [seg(words.reset, QUIET)] }
    return isStale ? { details: [seg(words.asOf(hhmm(limitsAt)), QUIET)] } : limitWords(reading.pct, reading.resetsAt, lengthMs, now)
  })()
  return {
    key,
    more: rowsOrNull([...lines, ...asOf, ...note]),
    ...budget(
      {
        key,
        icon: limitIcon(name, lengthMs),
        name: limitLabel(name),
        pct: reading.pct,
        ...said,
        isQuiet: reading.isReset || isStale,
        own: CLAUDE,
        mark,
        isTooEarly: mark !== null && isTooEarlyForPace(mark),
      },
      grid,
    ),
  }
}

/** How many turns before the last the details of Cost list. */
const EARLIER_TURNS = 4

const lastTurnWord = (receipt: Pick<NonNullable<Deck['receipt']>, 'costDelta' | 'durationMs' | 'edits' | 'errors'>) =>
  tr().session.lastTurnWas(receipt.costDelta ? usd(receipt.costDelta) : null, took(receipt.durationMs), receipt.edits, receipt.errors)

const percentWord = (share: number | null) => (share === null ? null : `${Math.round(share)}%`)

/** How much of the input the prompt cache served, and whether it is warm: a cold cache sends the whole context again at full price. */
const cacheFacts = (deck: Deck, now: number): Row[] => {
  const session = percentWord(cacheShare(deck.main.input))
  if (session === null) return []
  const lastTurn = deck.receipt ? percentWord(cacheShare(deck.receipt.input)) : null
  const words = tr().session
  const { warmUntil, ttl, missedFor } = deck.usage.cache
  const warm = warmUntil !== null && warmUntil > now ? [fact(words.cacheWarm, words.warmUntil(hhmm(warmUntil), ttl || null))] : []
  const missed = missedFor.length > 0 ? [fact(words.lastMiss, missedFor.map(cause => cause.replace(/_/g, ' ')).join(', '))] : []
  return [fact(words.fromCache, words.cacheShare(session, lastTurn || null)), ...warm, ...missed]
}

/** The model, which Claude Code shows below the prompt, is said here only in the details of the cost it makes. */
const modelFacts = (deck: Deck): Row[] => {
  const { model, effort, speed } = deck.main
  if (!model) return []
  const words = tr().session
  const firstToken = speed ? [fact(words.firstToken, words.firstTokenAfter((speed.ttftMs / 1000).toFixed(1)))] : []
  return [fact(words.model, `${modelName(model)}${effort ? ` · ${effort}` : ''}`), ...firstToken]
}

const SPENT_NAME_WIDTH = 14

const sumOf = (models: Spent[]): Omit<Spent, 'model'> =>
  models.reduce((sum, { sent, cached, out }) => ({ sent: sum.sent + sent, cached: sum.cached + cached, out: sum.out + out }), { sent: 0, cached: 0, out: 0 })

const spentWord = ({ sent, cached, out }: Omit<Spent, 'model'>) =>
  tr().session.spentTokens(amountOf(sent), amountOf(out), sent > 0 ? `${Math.round((cached * 100) / sent)}%` : null)

/** What each tool spent, and each of its models where it had several: Claude tells it by request, Codex in its own records. */
const spentFacts = (deck: Deck, snap: Snap | null): (Row | string)[] => {
  const { spent, since } = deck.main
  if (since === null) return []
  const words = tr().session
  const { codex = [] } = snap?.spent ?? {}
  const tools = [
    { tool: 'Claude', models: spent },
    { tool: 'Codex', models: codex },
  ]
    .map(({ tool, models }) => ({ tool, models: models.filter(({ sent, out }) => sent + out > 0).sort((a, b) => b.sent - a.sent) }))
    .filter(({ models }) => models.length > 0)
  const lines = tools.flatMap(({ tool, models }) => [
    { name: tool, value: [spentWord(sumOf(models)), ...(models.length === 1 ? models.map(({ model }) => modelName(model)) : [])].join(' · '), ink: TEXT },
    ...(models.length > 1 ? models.map(one => ({ name: `· ${modelName(one.model)}`, value: spentWord(one), ink: LABEL })) : []),
  ])
  if (lines.length === 0) return []
  if (tools.length > 1) lines.push({ name: words.together, value: spentWord(sumOf(tools.flatMap(({ models }) => models))), ink: TEXT })
  const width = Math.max(SPENT_NAME_WIDTH, ...lines.map(({ name }) => widthOf(name) + 1))
  return [words.tokensSince(hhmm(since)), ...lines.map(({ name, value, ink }): Row => [seg(padTo(name, width), QUIET), seg(value, ink)])]
}

/** Less than a cent is no news. */
const LEAST_COST = 0.01

/** What Claude cost in this session, and in the turn that runs: the last turn, the tokens of every tool, the cache and the model
 * are its details. */
const costItem = (deck: Deck, snap: Snap | null, room: number, now: number): Item | null => {
  const { costUsd } = deck.usage
  const words = tr().session
  if (costUsd === null && deck.main.steps === 0) return null
  const { costAtStart } = deck.turn
  const ofTurn = deck.main.isRunning && costUsd !== null && costAtStart !== null ? costUsd - costAtStart : 0
  // At rest the heading says what the last turn cost.
  const thisTurn: Row = ofTurn >= LEAST_COST ? [seg(`  +${usd(ofTurn)}`, TEXT), seg(` ${words.thisTurn}`, QUIET)] : []
  const value: Row = [seg(costUsd !== null ? usd(costUsd) : '—', TEXT), ...thisTurn]
  const cached = percentWord(cacheShare(deck.main.input))
  const fromCache: Row = cached ? [seg(`  ${cached}`, TEXT), seg(` ${words.fromCacheShort}`, QUIET)] : []
  const fitting = [[...value, ...fromCache], value].find(one => lengthOf(one) <= room) ?? value.slice(0, 1)
  const row: Row = [...lead(ICON.cost, words.cost), ...fitting]
  const last = deck.receipt
  const lastTurn = last ? [fact(words.lastTurn, lastTurnWord(last))] : []
  // The turns before the last, newest first, each by the time it ended: where the session's cost and time went.
  const earlier = deck.turns
    .slice(last ? -EARLIER_TURNS - 1 : -EARLIER_TURNS, last ? -1 : undefined)
    .reverse()
    .map(turn => fact(hhmm(turn.endedAt), lastTurnWord(turn)))
  const session = costUsd !== null ? [fact(words.thisSession, words.sessionCost(usd(costUsd)))] : []
  return {
    key: 'cost',
    row,
    more: moreOf(row, room + LEAD_WIDTH, [...session, ...lastTurn, ...earlier, ...spentFacts(deck, snap), ...cacheFacts(deck, now), ...modelFacts(deck)]),
    face: { kind: 'fact', icon: 'cost', name: words.cost, value },
  }
}

/**
 * The branch and git rows; the project, whose folder the person knows, is in the details of the branch, and a row of its own
 * only where there is no branch. The permission mode is not repeated: Claude Code shows it below the prompt.
 * `isShort`: there is no room for the row of git, so a star by the branch says that something is not committed.
 */
const placeItems = (snap: Snap | null, grid: Grid, isShort: boolean): (Item | null)[] => {
  const room = grid.half - LEAD_WIDTH
  const place = snap?.place
  if (!place) return []
  const words = tr().session
  const projectFact = fact(words.project, place.root || place.folder)
  if (!place.branch) {
    const row: Row = [...lead(ICON.project, words.project), seg(cut(place.folder, room))]
    const project: Item = {
      key: 'project',
      row,
      more: moreOf(row, grid.half, [place.root]),
      face: { kind: 'fact', icon: 'project', name: words.project, value: [seg(flat(place.folder))] },
    }
    return [project, isShort ? null : gitItem(place, room)]
  }
  const star = isShort && isDirty(place) ? [seg(ICON.dirty, TEXT, true)] : []
  const branch: Row = [...lead(ICON.branch, words.branch), seg(cut(place.branch, room - 1)), ...star]
  const branchLines = [
    ...(widthOf(place.branch) > room - 1 ? [place.branch] : []),
    projectFact,
    ...(place.lastCommit ? [fact(words.lastCommit, place.lastCommit)] : []),
  ]
  const item: Item = {
    key: 'branch',
    row: branch,
    more: rowsOrNull(branchLines),
    face: { kind: 'fact', icon: 'branch', name: words.branch, value: [seg(flat(place.branch)), ...star] },
  }
  return [item, isShort ? null : gitItem(place, room)]
}

/** The limits by name, for the strip above the prompt: each is null where Claude Code has not reported it. */
export const limitItems = (deck: Deck, grid: Grid, now: number) => ({
  fiveHours: limitItem(deck, grid, now, '5 hours', 5 * HOUR),
  sevenDays: limitItem(deck, grid, now, '7 days', 168 * HOUR),
  spend: limitItem(deck, grid, now, SPEND, 0),
})

export const sessionRows = (deck: Deck, snap: Snap | null, now: number, grid: Grid, isShort = false): Columns => ({
  left: present([
    contextItem(deck, grid, snap?.trend),
    limitItem(deck, grid, now, '5 hours', 5 * HOUR),
    limitItem(deck, grid, now, '7 days', 168 * HOUR),
    limitItem(deck, grid, now, SPEND, 0),
    costItem(deck, snap, grid.half - LEAD_WIDTH, now),
  ]),
  right: present(placeItems(snap, grid, isShort)),
})
