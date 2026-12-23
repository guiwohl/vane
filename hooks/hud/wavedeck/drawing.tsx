import type { EngineInterface } from 'claude-code'

import type { Snap, TestRun } from './types'
import type { Job, Table } from './agents'
import type { Deck } from './deck'
import type { Grid } from './grid'
import type { Ring } from './live'
import type { Ink, Item, Row, Seg } from './row'

export const TITLE = 'Wavedeck'

export type Elements = ReturnType<EngineInterface['ui']['resolve']>

export type Render = {
  surface: string
  props: { bodyColumns: number; placement?: string; scroll?: { bodyRows: number }; view?: { agentId?: string | null } }
}

export type Env = {
  isStill: boolean
  /** `surface:module` of the moving parts that faulted. */
  faulted: ReadonlySet<string>
  press: (row: string) => unknown
}

/** What one draw of the pane is made from, for the frame of characters and for the cards alike. */
export type Drawing = {
  render: Render
  elements: Elements
  env: Env
  deck: Deck
  /** What is on the pane: another tool with its limits and the runs of the last minutes, null while it has neither. */
  snap: Snap | null
  /** All that was read, with a tool that is here but has nothing to show yet. */
  read: Snap | null
  unfolded: string | null
  now: number
  width: number
  room: number
  /** Whether Claude's light runs: round the frame, or round the first card. */
  isWave: boolean
  jobs: Job[]
  codexJobs: Job[]
  /** The agents and the runs of every other tool: they share one table and one span of time. */
  allJobs: Job[]
  runs: TestRun[]
  /** The runs that may call for the person: a dotnet run kept from an earlier session is only a quiet row. */
  alertRuns: TestRun[]
  hidden: number
  /** How often each moving part's key has been used in this drawing: a tree takes each key once. */
  keys: Map<string, number>
}

export type Head = { title: string; icon: string; color: string; right: Row }

export type Panel = {
  drawing: Drawing
  width: number
  padding: number
  innerWidth: number
  grid: Grid
  table: Table
  alerts: Item[]
  /** Inline above the prompt the engine's own frame is the pane's: no sides, no bottom. */
  isBare: boolean
  /** Each heading row, with the colour of its section. */
  headings: Map<unknown, Ink>
  /** The most rows an open row may unfold into while a section is built. */
  mostDetails: number
  /** Whether the rows built last held the open one. */
  hasOpenRow: boolean
}

export type Built = {
  body: unknown[]
  crest: (ring: Ring, offset: number) => unknown
  bottomOf: (ring: Ring | null, offset: number) => unknown
  inside: (content: unknown) => unknown
  headings: Map<unknown, Ink>
  width: number
}

/** A piece of a row in its colour, or a part of its text. */
export const textOf = ({ elements: { Text } }: Drawing, piece: Seg, text = piece.text) => (
  <Text color={piece.color} {...(piece.bold ? { bold: true } : {})} {...(piece.back ? { backgroundColor: piece.back } : {})}>
    {text}
  </Text>
)
