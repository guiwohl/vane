import { codexRows } from './agents'
import type { Drawing } from './drawing'
import type { GaugeFace } from './face'
import type { Grid } from './grid'
import { CLAUDE, CODEX } from './look'
import { present } from './row'
import type { Columns, Ink, Item } from './row'
import { limitItems } from './session'

export type LimitItem = Item & { face: GaugeFace }
export type ToolLimits = { tool: string; ink: Ink; items: LimitItem[] }

const gaugesOf = (items: (Item | null)[]) => present(items).filter((item): item is LimitItem => item.face?.kind === 'gauge')

const inOrder = ({ left, right }: Columns) =>
  gaugesOf([...left, ...right]).sort((a, b) => Number(a.face.icon === 'days') - Number(b.face.icon === 'days'))

/** The limits of every tool, Claude's first, the shorter window before the longer; a tool without limits is left out. */
export const everyLimit = ({ deck, snap, now }: Pick<Drawing, 'deck' | 'snap' | 'now'>, grid: Grid): ToolLimits[] => {
  const claude = limitItems(deck, grid, now)
  const tools: ToolLimits[] = [
    { tool: 'Claude', ink: CLAUDE, items: gaugesOf([claude.fiveHours, claude.sevenDays, claude.spend]) },
    { tool: 'Codex', ink: CODEX, items: snap?.codex ? inOrder(codexRows(snap.codex, now, grid)) : [] },
  ]
  return tools.filter(({ items }) => items.length > 0)
}
