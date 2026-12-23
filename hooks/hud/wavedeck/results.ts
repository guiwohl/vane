import type { TestRun } from './types'
import type { Deck } from './deck'
import type { ChecksFace, TestFace } from './face'
import { TEXT, LABEL, QUIET, TRACK, GOOD, ICON, GLYPH, COLORS } from './look'
import type { Grid } from './grid'
import { when } from './limits'
import { sign } from './live'
import { cut, fact, flat, hhmm, isLive, isSameDay, lead, LEAD_WIDTH, lengthOf, NAME_WIDTH, padLeft, padTo, rowsOrNull, seg, took, widthOf } from './row'
import type { Ink, Item, Row, Seg } from './row'
import { tr } from './text'

/** `isKept`: the count stands at 0 too. */
type Tallied = { mark: string; amount: number; word: string; color: Ink; isKept?: boolean }

const WIDEST_TALLY = 16
const END_WIDTH = 7
const COUNT_GAP = 3

const tally = (items: Tallied[], room: number): Row => {
  const full = Math.floor(room / items.length)
  const isShort = items.some(item => widthOf(`${item.mark} ${item.amount} ${item.word} `) > full)
  const width = isShort ? full : Math.min(WIDEST_TALLY, full)
  return items.flatMap(item => {
    if (item.amount === 0 && !item.isKept) return []
    const isQuiet = item.amount === 0
    const word = isShort ? '' : ` ${item.word}`
    const amount = String(item.amount)
    return [
      seg(`${item.mark} `, isQuiet ? TRACK : item.color),
      seg(amount, isQuiet ? QUIET : TEXT, !isQuiet),
      seg(padTo(word, Math.max(0, width - 2 - amount.length)), QUIET),
    ]
  })
}

export const checksOf = (deck: Deck) =>
  Object.values(deck.gate.totals).reduce(
    (sum, total) => ({
      rule: sum.rule + total.rule,
      ask: sum.ask + total.ask,
      cleared: sum.cleared + total.cleared,
      deny: sum.deny + total.deny,
    }),
    { rule: 0, ask: 0, cleared: 0, deny: 0 },
  )

type Totals = ReturnType<typeof checksOf>
type CheckLook = { mark: string; word: string; color: Ink }

const checks = (): Record<'rule' | 'cleared' | 'ask' | 'deny', CheckLook> => {
  const words = tr().results
  return {
    rule: { mark: GLYPH.square, word: words.allowed, color: GOOD },
    cleared: { mark: ICON.approved, word: words.approved, color: TEXT },
    ask: { mark: ICON.pending, word: words.asksYou, color: COLORS.warn },
    deny: { mark: ICON.failed, word: words.denied, color: COLORS.bad },
  }
}

const checkOf = (verdict: string): CheckLook => (checks() as Record<string, CheckLook>)[verdict] ?? checks().rule

const totalOf = (totals: Totals) => totals.rule + totals.cleared + totals.ask + totals.deny

/** What needs a look. */
const checkWords = ({ ask, deny }: Totals): Seg[] => [
  ...(ask > 0 ? [seg(tr().results.asks(ask), COLORS.warn)] : []),
  ...(deny > 0 ? [seg(tr().results.deniedCount(deny), COLORS.bad)] : []),
]

const checksFace = (deck: Deck, totals: Totals): ChecksFace => {
  const allowed = totals.rule + totals.cleared
  const isKnown = (verdict: string): verdict is keyof Totals => verdict in totals
  return {
    kind: 'checks',
    name: tr().results.allowedName,
    totals,
    recent: deck.gate.recent.map(({ verdict }) => ({ ink: checkOf(verdict).color, verdict: isKnown(verdict) ? verdict : 'rule' })),
    words: [...checkWords(totals).map((word): Row => [word]), ...(allowed > 0 ? [[seg(tr().results.allowedCount(allowed), QUIET)]] : [])],
  }
}

/** What was allowed stands where the percents of the rows above stand; what waits or was denied keeps its words, the strip gives way. */
const checkStrip = (deck: Deck, width: number, barWidth: number): Seg[] => {
  const totals = checksOf(deck)
  const said = checkWords(totals)
  // Where the words do not fit whole each number has its sign instead: none of them may be cut away.
  const isWhole = lengthOf(said) + 2 * (said.length - 1) <= width
  const { ask, deny } = checks()
  const marked = [
    ...(totals.ask > 0 ? [seg(`${ask.mark} ${totals.ask}`, ask.color)] : []),
    ...(totals.deny > 0 ? [seg(`${deny.mark} ${totals.deny}`, deny.color)] : []),
  ]
  const words = (isWhole ? said : marked).map(word => ({ ...word, text: `  ${word.text}` }))
  const room = Math.max(0, Math.min(barWidth, width - 5 - lengthOf(words)))
  // How many were allowed is in the details: the strip shows them, the words what needs a look.
  const counts = words
  const squares = (room > 0 ? deck.gate.recent.slice(-room) : []).reduce<Seg[]>((out, check) => {
    const { mark, color } = checkOf(check.verdict)
    const last = out[out.length - 1]
    if (last && last.color === color) last.text += mark
    else out.push({ text: mark, color })
    return out
  }, [])
  const [first, ...others] = counts
  if (room === 0 && first) return [{ ...first, text: first.text.trimStart() }, ...others]
  return [...squares, seg(' '.repeat(room - lengthOf(squares))), ...counts]
}

export const checkItem = (deck: Deck, width: number, grid: Grid): Item | null => {
  const totals = checksOf(deck)
  if (totalOf(totals) === 0) return null
  const tallied = (['rule', 'cleared', 'ask', 'deny'] as const).map(verdict => ({ ...checks()[verdict], amount: totals[verdict] }))
  const recent = deck.gate.recent
    .slice(-8)
    .reverse()
    .map((check): Row => {
      const { mark, word, color } = checkOf(check.verdict)
      return [
        seg((check.at > 0 ? hhmm(check.at) : '').padEnd(6), QUIET),
        seg(`${mark} `, color),
        seg(padTo(word, LEAD_WIDTH), LABEL),
        seg(flat(check.detail), QUIET),
      ]
    })
  return {
    key: 'checks',
    row: [...lead(ICON.checks, tr().results.allowedName, totals.ask > 0 ? COLORS.warn : GOOD), ...checkStrip(deck, width - LEAD_WIDTH, grid.barWidth)],
    more: () => [tally(tallied, width - 4), ...recent],
    face: checksFace(deck, totals),
  }
}

type Shown = { words: boolean; took: boolean; when: boolean }
const NOTHING: Shown = { words: false, took: false, when: false }

const dayWords = (run: TestRun, now: number, hasWhen: boolean): string[] => {
  const isToday = isSameDay(run.at, now)
  const time = hhmm(run.at)
  if (hasWhen) return isToday ? [] : [time]
  return [isToday ? time : tr().results.dayTime(when(run.at, now), time)]
}

const endedWords = (run: TestRun, now: number, shown: Shown): string[] => [
  ...dayWords(run, now, shown.when),
  ...(run.seconds > 0 && !shown.took ? [tr().results.took(took(run.seconds * 1000))] : []),
]

export const testMore = (run: TestRun, now: number, shown: Shown = NOTHING): Row[] => {
  const ended = endedWords(run, now, shown)
  const unnamed = run.failed - run.names.length
  const words = tr().results
  return [
    ...run.names.map((name): Row => [seg(`${ICON.failed} `, COLORS.bad), seg(name)]),
    ...(unnamed > 0 && run.names.length > 0 ? [[seg(words.andMore(unnamed), QUIET)]] : []),
    ...(shown.words ? [] : [fact(words.result, words.resultOf(run.passed, run.failed, run.skipped))]),
    ...(ended.length > 0 ? [fact(words.ended, tr().common.list(ended))] : []),
  ]
}

const countsOf = (run: TestRun): Tallied[] => {
  const words = tr().results
  return [
    { mark: GLYPH.square, amount: run.passed, word: words.passed, color: GOOD, isKept: true },
    { mark: ICON.failed, amount: run.failed, word: words.failed, color: COLORS.bad },
    { mark: ICON.skipped, amount: run.skipped, word: words.skipped, color: LABEL },
  ]
}

const TIERS: Shown[] = [
  { words: true, took: true, when: true },
  { words: false, took: true, when: true },
  { words: false, took: false, when: true },
  NOTHING,
]

/** The width of each of the three count columns: a count stands in one column in every run, and what no run has takes no room. */
const columnWidths = (table: Tallied[][], hasWords: boolean) =>
  [0, 1, 2].map(column =>
    Math.max(
      0,
      ...table
        .map(counts => counts[column])
        .map(tallied =>
          !tallied || (tallied.amount === 0 && column > 0)
            ? 0
            : 2 + String(tallied.amount).length + (hasWords ? widthOf(tallied.word) + 1 : 0) + COUNT_GAP,
        ),
    ),
  )

const endWidth = (tier: Shown) => END_WIDTH * (Number(tier.took) + Number(tier.when))

const middleWidth = (table: Tallied[][], tier: Shown) =>
  columnWidths(table, tier.words).reduce((sum, width) => sum + width, 0) - (endWidth(tier) > 0 ? 0 : COUNT_GAP)

/** A count carries the colour its mark has in the row. */
const testFace = (run: TestRun): TestFace => {
  const { passed, failed, skipped, seconds, at } = run
  const counts = countsOf(run)
    .filter(({ amount, isKept }) => amount > 0 || isKept)
    .map(({ amount, word, color }): Row => [seg(String(amount), color, true), seg(` ${word}`, QUIET)])
  return { kind: 'test', name: flat(run.name), passed, failed, skipped, seconds, at, counts }
}

/** `runs` are all the rows of the table. A number is never cut: where the counts do not fit, the name gives way, then leaves. */
export const testItem = (run: TestRun, now: number, width: number, runs: TestRun[] = [run]): Item => {
  const table = runs.map(countsOf)
  const tier = TIERS.find(candidate => LEAD_WIDTH + middleWidth(table, candidate) + endWidth(candidate) <= width) ?? NOTHING
  const nameWidth = Math.min(NAME_WIDTH, width - 2 - middleWidth(table, tier) - endWidth(tier))
  const widths = columnWidths(table, tier.words)
  const middle = countsOf(run).flatMap((tallied, column): Row => {
    const columnWidth = widths[column] ?? 0
    if (columnWidth === 0) return []
    if (tallied.amount === 0 && column > 0) return [seg(' '.repeat(columnWidth))]
    const word = padTo(tier.words ? ` ${tallied.word}` : '', Math.max(0, columnWidth - 2 - String(tallied.amount).length))
    return [seg(`${tallied.mark} `, tallied.color), seg(String(tallied.amount), TEXT, true), seg(word, QUIET)]
  })
  const end: Row = [
    ...(tier.took ? [seg(padLeft(run.seconds > 0 ? took(run.seconds * 1000) : '', END_WIDTH), QUIET)] : []),
    ...(tier.when ? [seg(padLeft(when(run.at, now), END_WIDTH), LABEL)] : []),
  ]
  const lastCount = middle[middle.length - 1]
  if (lastCount && !isLive(lastCount) && endWidth(tier) === 0) lastCount.text = lastCount.text.trimEnd()
  const name = nameWidth >= 3 ? padTo(cut(run.name, nameWidth - 1), nameWidth) : ''
  const room = width - 2 - widthOf(name) - lengthOf(middle) - lengthOf(end)
  const signColor = run.failed > 0 ? COLORS.bad : GOOD
  return {
    key: `test-${run.name}`,
    more: rowsOrNull(testMore(run, now, tier)),
    face: testFace(run),
    row: [
      sign(`test-${run.name}-${run.at}`, ICON.tests, signColor, 'flash'),
      seg(` ${name}`, LABEL),
      ...middle,
      seg(' '.repeat(Math.max(0, room))),
      ...end,
    ],
  }
}

const SECONDS_PER_UNIT: Record<string, number> = { h: 3600, m: 60, s: 1, ms: 0.001 }

const dotnetSummary = /Failed:\s*(\d+), Passed:\s*(\d+), Skipped:\s*(\d+), Total:\s*\d+, Duration: ([^-]*?) - /g

const secondsOf = (duration: string) =>
  [...duration.matchAll(/([\d.]+)\s*(ms|h|m|s)/g)].reduce((sum, part) => sum + Number(part[1]) * (SECONDS_PER_UNIT[part[2] ?? 's'] ?? 0), 0)

export const dotnetRun = (output: string, at: number): TestRun | null => {
  const summaries = [...output.matchAll(dotnetSummary)]
  if (summaries.length === 0) return null
  const sum = (group: number) => summaries.reduce((total, summary) => total + Number(summary[group]), 0)
  const seconds = summaries.map(summary => secondsOf(summary[4] ?? ''))
  const names = [...output.matchAll(/^\s*Failed (\S+) \[/gm)].map(match => (match[1] ?? '').split('.').slice(-2).join('.'))
  return {
    name: 'dotnet',
    failed: sum(1),
    passed: sum(2),
    skipped: sum(3),
    seconds: Math.max(...seconds),
    at,
    names: [...new Set(names)].slice(0, 3),
  }
}
