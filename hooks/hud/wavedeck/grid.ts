import { DETAILS_WIDTH, LEAD_WIDTH } from './row'

export type Grid = { isTwo: boolean; half: number; barWidth: number; hasDetails: boolean }

const LONGEST_BAR = 24
const PERCENT_WIDTH = 5
const BAR_GAP = 2
const LEAST_BAR = 3
const LEAST_DETAILS_ROOM = 4
const DIVIDER_WIDTH = 4

/** Two columns with a divider where both fit, else one. The bar takes what the words leave; in a very narrow pane the details
 * give way to it, then the bar itself. */
export const gridOf = (width: number): Grid => {
  const column = Math.floor((width - DIVIDER_WIDTH) / 2)
  const fixed = LEAD_WIDTH + PERCENT_WIDTH + BAR_GAP + DETAILS_WIDTH
  const isTwo = column >= fixed + 6
  const half = isTwo ? column : width
  const hasDetails = half - fixed >= LEAST_DETAILS_ROOM
  const room = half - (hasDetails ? fixed : LEAD_WIDTH + PERCENT_WIDTH)
  return { isTwo, half, hasDetails, barWidth: room < LEAST_BAR ? 0 : Math.min(LONGEST_BAR, room) }
}

/** `gap`: a blank row is drawn after that many rows of the section while there is air. */
type Size = { full: number; lean: number; rank: number; gap?: number; isLive?: boolean }

/** What the pane shows in `room` rows. A blank row stays between sections as long as it can; sections give way from the highest
 * `rank`, first each to its `lean` size (0: it is left out), then the blank rows go, then whole sections (never the first rank);
 * one that has something running (`isLive`) first keeps its heading line. What is given back is the lowest rank first. */
export const planOf = (sections: Size[], room: number) => {
  const isLean = sections.map(() => false)
  const isHidden = sections.map(() => false)
  const isHeadOnly = sections.map(() => false)
  const rowsOf = (index: number) =>
    isHidden[index] || isHeadOnly[index] ? 0 : ((isLean[index] ? sections[index]?.lean : sections[index]?.full) ?? 0)
  const isShown = (index: number) => !isHidden[index] && (rowsOf(index) > 0 || isHeadOnly[index])
  const shownCount = () => sections.filter((_, index) => isShown(index)).length
  const gappedCount = () => sections.filter((section, index) => (section.gap ?? 0) > 0 && rowsOf(index) > (section.gap ?? 0)).length
  const cost = (hasAir: boolean) => {
    const headingsAndRows = sections.reduce((total, _, index) => total + (isShown(index) ? rowsOf(index) + 1 : 0), 0)
    return 1 + headingsAndRows + (hasAir ? Math.max(0, shownCount() - 1) + gappedCount() : 0)
  }
  const lastFirst = sections.map((_, index) => index).sort((a, b) => (sections[b]?.rank ?? 0) - (sections[a]?.rank ?? 0))
  const firstRank = Math.min(...sections.map(section => section.rank))
  for (const index of lastFirst) {
    if (cost(true) <= room) break
    isLean[index] = true
  }
  const canLeave = (index: number) => (sections[index]?.rank ?? 0) > firstRank
  if (cost(true) > room) {
    for (const index of lastFirst) {
      if (cost(false) <= room) break
      if (!canLeave(index)) continue
      if (sections[index]?.isLive) isHeadOnly[index] = true
      else isHidden[index] = true
    }
  }
  for (const index of lastFirst) {
    if (cost(false) <= room) break
    if (canLeave(index)) isHidden[index] = true
  }
  // What the big ones gave up may be room enough for a small one.
  for (const index of [...lastFirst].reverse()) {
    for (const [flags, hasAir] of [
      [isHidden, false],
      [isHeadOnly, false],
      [isLean, cost(true) <= room],
    ] as const) {
      if (!flags[index]) continue
      flags[index] = false
      if (cost(hasAir) > room) flags[index] = true
    }
  }
  const hasAir = cost(true) <= room
  return { isLean, isHidden, isHeadOnly, hasAir, spare: Math.max(0, room - cost(hasAir)) }
}
