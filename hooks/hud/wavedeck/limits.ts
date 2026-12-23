import type { LimitPoint } from './types'
import { TEXT, QUIET, COLORS, ICON } from './look'
import { fact, hhmm, isSameDay, RED_FROM, seg, shade } from './row'
import type { Row } from './row'
import { tr } from './text'
import { en } from './text/en'

export const HOUR = 3_600_000
const MINUTE = 60_000
const MINUTES_PER_DAY = 1440

/** English only, for the code that has not moved to `tr().limits.ended` yet. */
export const ENDED = en.limits.ended

export const dayTime = (at: number, now: number) => (isSameDay(at, now) ? hhmm(at) : tr().limits.dayTime(new Date(at).getDay(), hhmm(at)))

export const resets = (at: number | null | undefined, now: number): Row =>
  !at || at <= now ? [] : [seg(`${ICON.reset} `, QUIET), seg(dayTime(at, now), TEXT)]

export const when = (at: number, now: number) =>
  isSameDay(at, now) ? hhmm(at) : tr().limits.date(new Date(at).getMonth(), new Date(at).getDate())

const untilWord = (minutes: number) =>
  minutes >= MINUTES_PER_DAY
    ? tr().limits.daysHours(Math.floor(minutes / MINUTES_PER_DAY), Math.floor((minutes % MINUTES_PER_DAY) / 60))
    : tr().limits.hoursMinutes(Math.floor(minutes / 60), minutes % 60)

/** A reading older than this says nothing of the pace now. */
const OLDEST_FOR_PACE_MS = HOUR
/** Nor does the first part of a window, in percent of it: one request after its start is already far ahead of the time. */
const LEAST_PASSED_FOR_PACE = 2

/** A step past the time too small to see says nothing but noise. */
export const LEAST_AHEAD = 2

export const isTooEarlyForPace = (passedPercent: number) => passedPercent < LEAST_PASSED_FOR_PACE

export const limitMore = (percent: number, resetsAt: number | null | undefined, lengthMs: number, now: number, readAt = now): Row[] => {
  if (!resetsAt || resetsAt <= now) return []
  const start = resetsAt - lengthMs
  const spent = now - start
  const usedAtReset = spent > 0 ? (percent / spent) * lengthMs : 0
  const minutesLeft = Math.ceil((resetsAt - now) / MINUTE)
  const hasPace = !isTooEarlyForPace((spent / lengthMs) * 100) && percent > 0 && now - readAt <= OLDEST_FOR_PACE_MS
  const words = tr().limits
  const paceFact = () =>
    usedAtReset > 100
      ? fact(words.atThisPace, words.runsOutAt(dayTime(start + (spent * 100) / percent, now)), COLORS.bad)
      : fact(words.atThisPace, words.usedByThen(Math.round(usedAtReset)), shade(usedAtReset, TEXT))
  return [fact(words.resets, words.resetsAt(dayTime(resetsAt, now), untilWord(minutesLeft))), ...(hasPace ? [paceFact()] : [])]
}

/** Earlier the pace says little. */
const FORECAST_FROM = 50

/** How long a limit still lasts at the pace of its window, where that is not till its reset: it says more than the reset does. */
export const lastsFor = (percent: number, resetsAt: number | null | undefined, lengthMs: number, now: number, readAt = now): Row | null => {
  if (!resetsAt || resetsAt <= now || percent < FORECAST_FROM || percent >= 100 || now - readAt > OLDEST_FOR_PACE_MS) return null
  const spent = now - (resetsAt - lengthMs)
  const passedPercent = (spent / lengthMs) * 100
  if (isTooEarlyForPace(passedPercent) || percent - passedPercent < LEAST_AHEAD) return null
  return [seg(tr().limits.lastsFor(agoWord((spent * (100 - percent)) / percent)), percent >= RED_FROM ? COLORS.bad : COLORS.warn)]
}

/** How long until a moment, to the nearest: an hour less or more matters while there are few. */
const spanLeft = (ms: number) => {
  const words = tr().limits
  if (ms < 2 * HOUR) return words.minutes(Math.max(1, Math.ceil(ms / MINUTE)))
  return ms < 48 * HOUR ? words.hours(Math.round(ms / HOUR)) : words.days(Math.round(ms / (24 * HOUR)))
}

/** What stands beside the number of a limit: how long it lasts, where that is not till its reset, else the reset. */
export const limitWords = (
  percent: number,
  resetsAt: number | null | undefined,
  lengthMs: number,
  now: number,
  readAt = now,
): { details: Row; whole?: Row } => {
  const forecast = lengthMs > 0 ? lastsFor(percent, resetsAt, lengthMs, now, readAt) : null
  const reset = resets(resetsAt, now)
  if (forecast) return { details: forecast, whole: [...forecast, seg(' '), ...reset] }
  if (!resetsAt || reset.length === 0) return { details: reset }
  return { details: reset, whole: [...reset, seg(tr().limits.inTime(spanLeft(resetsAt - now)), QUIET)] }
}

const PACE_SPAN_MS = 30 * MINUTE
const LEAST_PACE_SPAN_MS = 5 * MINUTE

/** Percent per ms over the last half hour of a window's trail, or since its first reading; null over too short a span. */
export const recentRate = (trail: LimitPoint[], now: number): { rate: number; minutes: number } | null => {
  const from = now - PACE_SPAN_MS
  const before = [...trail].reverse().find(point => point.at <= from)
  const start = before ? { at: from, pct: before.pct } : trail[0]
  const last = trail[trail.length - 1]
  if (!start || !last || now - start.at < LEAST_PACE_SPAN_MS) return null
  return { rate: Math.max(0, last.pct - start.pct) / (now - start.at), minutes: Math.round((now - start.at) / MINUTE) }
}

/** The forecast of a window from its recent pace, beside the one from its whole length: a burst after a quiet hour shows here first. */
export const recentFact = (trail: LimitPoint[], percent: number, resetsAt: number | null | undefined, now: number): Row[] => {
  const recent = recentRate(trail, now)
  if (!recent || !resetsAt || resetsAt <= now) return []
  const words = tr().limits
  const name = words.lastMinutes(recent.minutes)
  if (recent.rate === 0) return [fact(name, words.nothingUsed)]
  const atReset = percent + recent.rate * (resetsAt - now)
  if (atReset > 100) return [fact(name, words.recentRunsOutAt(dayTime(now + (100 - percent) / recent.rate, now)), COLORS.bad)]
  return [fact(name, words.recentUsedByThen(Math.round(atReset)), shade(atReset, TEXT))]
}

/** A window is told of before it runs out only once it is half used: earlier the pace of half an hour says little. */
export const WARN_FROM = 50

/** When a window past half used runs out before it resets, at the pace of its recent half hour; null when it lasts. */
export const runsOutAt = (trail: LimitPoint[], percent: number, resetsAt: number | null, now: number): number | null => {
  if (percent < WARN_FROM || percent >= 100 || !resetsAt || resetsAt <= now) return null
  const recent = recentRate(trail, now)
  if (!recent || recent.rate === 0) return null
  const at = now + (100 - percent) / recent.rate
  return at < resetsAt ? at : null
}

export const passed = (resetsAt: number | null | undefined, lengthMs: number, now: number) =>
  !resetsAt || resetsAt <= now ? null : 100 - ((resetsAt - now) / lengthMs) * 100

/** The ids of the windows, not their names: `limitLabel` says them in the pane's language. */
export const SPEND = 'Spend'

export const limitName = (kind: string): string | null => {
  if (/five|5.?h/i.test(kind)) return '5 hours'
  if (/^seven[_ -]?days?$|^7.?d$/i.test(kind)) return '7 days'
  if (/^spend/i.test(kind)) return SPEND
  return null
}

/** The name the pane shows for the id `limitName` gives. */
export const limitLabel = (name: string) => {
  const words = tr().limits
  if (name === '5 hours') return words.fiveHours
  if (name === '7 days') return words.sevenDays
  return name === SPEND ? words.spend : name
}

export const spanOf = (minutes: number) =>
  minutes > MINUTES_PER_DAY ? tr().limits.spanDays(Math.round(minutes / MINUTES_PER_DAY)) : tr().limits.spanHours(Math.round(minutes / 60))

export const agoWord = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / MINUTE))
  const words = tr().limits
  if (minutes < 60) return words.minutes(minutes)
  // One day would say the same of 25 hours and of 47.
  if (minutes < 2 * MINUTES_PER_DAY) return words.hours(Math.floor(minutes / 60))
  return words.days(Math.floor(minutes / MINUTES_PER_DAY))
}

/** A window that has ended since the last report is 0 and not measured until the next one. */
export const limitNow = (limit: { pct: number; resetsAt?: number | null }, now: number) =>
  limit.resetsAt != null && limit.resetsAt <= now
    ? { pct: 0, resetsAt: null, isReset: true }
    : { pct: limit.pct, resetsAt: limit.resetsAt ?? null, isReset: false }
