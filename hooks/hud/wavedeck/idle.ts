import type { Drawing } from './drawing'
import { ICON, LABEL, QUIET } from './look'
import { lengthOf, seg } from './row'
import type { Item, Row } from './row'
import { tr } from './text'

/** The tools that are here, but have neither a limit nor work to show, share one quiet row. */
export const idleItem = ({ read, snap }: Pick<Drawing, 'read' | 'snap'>, width = Infinity): Item | null => {
  const tools = read?.codex && !snap?.codex ? ['Codex'] : []
  if (tools.length === 0) return null
  const words = tr().sections
  const name = words.idleTools(tools.length)
  const said: Row = [seg(tools.join(' · '), LABEL)]
  const whole: Row = [seg(`${ICON.idle} ${name}  `, QUIET), ...said]
  const more = (): Row[] => [[seg(words.noLimitsYet, QUIET)]]
  return { key: 'idle-tools', row: lengthOf(whole) <= width ? whole : said, more, face: { kind: 'idle', name, tools: said } }
}
