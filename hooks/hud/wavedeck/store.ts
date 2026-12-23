import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type {
  AgentCard, Gate, LogLine, Loop, Main, Open, PastTurn, Receipt, Snap, TestRun, Turn, Usage,
} from './types'
import {
  DEFAULT_GATE, DEFAULT_MAIN, DEFAULT_TURN, DEFAULT_USAGE,
  listOf, normalizeCard, normalizeGate, normalizeMain, normalizeTurn, normalizeUsage,
} from './core'
import { deckOf } from './deck'
import type { Deck } from './deck'
import type { Look } from './look'

export const CLOSED: Open = { row: null }
export const EMPTY: Snap = {
  ram: null, commit: null, cpu: null, threads: 0, gpu: null, disks: [], top: [], place: null, codex: null, spent: null, error: null,
}

const snap = atom({ plugin: 'vane', key: 'wdSnap' } as const, null, { shape: 'snap-6' })
const open = atom({ plugin: 'vane', key: 'wdOpen' } as const, CLOSED, { shape: 'open-2' })
const dotnet = atom({ plugin: 'vane', key: 'wdDotnet' } as const, null, { shape: 'dotnet-1' })

const main = atom({ plugin: 'vane', key: 'wdMain' } as const, DEFAULT_MAIN)
const usage = atom({ plugin: 'vane', key: 'wdUsage' } as const, DEFAULT_USAGE)
const gate = atom({ plugin: 'vane', key: 'wdGate' } as const, DEFAULT_GATE)
const agents = atom({ plugin: 'vane', key: 'wdAgents' } as const, [])
const loops = atom({ plugin: 'vane', key: 'wdLoops' } as const, [])
const log = atom({ plugin: 'vane', key: 'wdLog' } as const, [])
const turn = atom({ plugin: 'vane', key: 'wdTurn' } as const, DEFAULT_TURN)
const receipt = atom({ plugin: 'vane', key: 'wdReceipt' } as const, null)
const turns = atom({ plugin: 'vane', key: 'wdTurns' } as const, [])
const palette = atom({ plugin: 'vane', key: 'wdPalette' } as const, 'dark')

// Every read goes through a normaliser, so a half-written value still reads.
export async function getMain($: EngineInterface): Promise<Main> {
  return normalizeMain(await read($, main))
}
export async function getUsage($: EngineInterface): Promise<Usage> {
  return normalizeUsage(await read($, usage))
}
export async function getGate($: EngineInterface): Promise<Gate> {
  return normalizeGate(await read($, gate))
}
export async function getCards($: EngineInterface): Promise<AgentCard[]> {
  return listOf<unknown>(await read($, agents)).map(normalizeCard)
}
export async function getTurn($: EngineInterface): Promise<Turn> {
  return normalizeTurn(await read($, turn))
}

/** Everything the pane draws from the session. */
export async function readDeck($: EngineInterface): Promise<Deck> {
  const [rawMain, rawUsage, rawGate, rawAgents, rawLoops, rawLog, rawTurn, rawReceipt, rawTurns] = await Promise.all([
    read($, main), read($, usage), read($, gate), read($, agents), read($, loops), read($, log), read($, turn), read($, receipt),
    read($, turns),
  ])
  return deckOf({
    main: rawMain,
    usage: rawUsage,
    gate: rawGate,
    agents: rawAgents,
    loops: rawLoops,
    log: rawLog,
    turn: rawTurn,
    receipt: rawReceipt,
    turns: rawTurns,
  })
}

// The state library's `update` and `read` take an atom written in the file they are called in, so every write goes through here.
export function updateMain($: EngineInterface, change: (main: Main) => Main) {
  return update($, main, change)
}
export function updateUsage($: EngineInterface, change: (usage: Usage) => Usage) {
  return update($, usage, change)
}
export function updateGate($: EngineInterface, change: (gate: Gate) => Gate) {
  return update($, gate, change)
}
export function updateAgents($: EngineInterface, change: (agents: AgentCard[]) => AgentCard[]) {
  return update($, agents, change)
}
export function updateLoops($: EngineInterface, change: (loops: Loop[]) => Loop[]) {
  return update($, loops, change)
}
export function updateLog($: EngineInterface, change: (log: LogLine[]) => LogLine[]) {
  return update($, log, change)
}
export function updateTurn($: EngineInterface, change: (turn: Turn) => Turn) {
  return update($, turn, change)
}
export function updateReceipt($: EngineInterface, change: (receipt: Receipt | null) => Receipt | null) {
  return update($, receipt, change)
}
export function updateTurns($: EngineInterface, change: (turns: PastTurn[]) => PastTurn[]) {
  return update($, turns, change)
}
export function updateSnap($: EngineInterface, change: (snap: Snap | null) => Snap | null) {
  return update($, snap, change)
}
export function updateOpen($: EngineInterface, change: (open: Open) => Open) {
  return update($, open, change)
}
export function updateDotnet($: EngineInterface, change: (run: TestRun | null) => TestRun | null) {
  return update($, dotnet, change)
}
export async function getSnap($: EngineInterface) {
  return read($, snap)
}
export async function getOpen($: EngineInterface) {
  return read($, open)
}
export async function getDotnet($: EngineInterface) {
  return read($, dotnet)
}

export async function getPalette($: EngineInterface): Promise<Look['palette']> {
  return read($, palette)
}
export async function setPalette($: EngineInterface, next: Look['palette']) {
  if ((await read($, palette)) !== next) await update($, palette, () => next)
}
