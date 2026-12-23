import {
  listOf, normalizeCard, normalizeGate, normalizeLog, normalizeMain, normalizeReceipt, normalizeTurn, normalizeTurns,
  normalizeUsage,
} from './core'
import type { AgentCard, Gate, LogLine, Loop, Main, PastTurn, Receipt, Turn, Usage } from './types'

export type Card = AgentCard
export type Line = LogLine

/** What the pane draws from the stored session, under the names the drawing uses. */
export type Deck = {
  main: Main
  usage: Usage
  gate: Gate
  agents: Card[]
  loops: Loop[]
  log: Line[]
  turn: Turn
  receipt: Receipt | null
  /** The main turns that have ended, the newest last. */
  turns: PastTurn[]
}

/** When this session began as far as the deck knows: its first line, agent or turn. Infinity while nothing has happened. */
export const sessionStart = (deck: Deck) => {
  const times = [...deck.log.map(line => line.at), ...deck.agents.map(card => card.spawnedAt), deck.turn.startedAt]
  return Math.min(Infinity, ...times.filter(at => at > 0))
}

/** A deck from stored values as they come, whatever shape they were saved in. */
export const deckOf = (raw: Partial<Record<keyof Deck, unknown>>): Deck => ({
  main: normalizeMain(raw.main),
  usage: normalizeUsage(raw.usage),
  gate: normalizeGate(raw.gate),
  agents: listOf<unknown>(raw.agents).map(normalizeCard),
  loops: listOf<Loop>(raw.loops),
  log: normalizeLog(raw.log),
  turn: normalizeTurn(raw.turn),
  receipt: normalizeReceipt(raw.receipt),
  turns: normalizeTurns(raw.turns),
})
