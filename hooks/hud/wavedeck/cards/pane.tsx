import { alertItems } from '../alerts'
import type { Drawing } from '../frame'
import { compactCard } from './compact'
import { kitOf } from './kit'
import type { Kit } from './kit'
import { agentsCard, computerCard, logCard, sessionCard, testsCard } from './sections'
import { alertsCard, header } from './status'
import type { AlertItem } from './status'

/** From this width two columns of cards stand side by side: a wider card would only stretch its gaps. */
const WIDE = 125
const LEAST_LOG = 5
const MOST_LOG = 9
/** The rows a pane needs for all its cards with the least log: each row more is a line of the log. */
const ROWS_OF_ALL = 38
const ROWS_OF_ALL_WIDE = 28
const INLINE_ROWS = 8

const alertsOf = (kit: Kit) => {
  const { deck, read, alertRuns, now, width } = kit.drawing
  return alertItems(deck, read, alertRuns, now, width).filter((item): item is AlertItem => item.face?.kind === 'alert')
}

const logLines = (drawing: Drawing, rowsOfAll: number) => Math.min(MOST_LOG, Math.max(LEAST_LOG, LEAST_LOG + drawing.room - rowsOfAll))

/** The pane as the desktop app draws it: rounded cards on its own ground, what needs the person first. */
export const cardsPane = (given: Drawing) => {
  const { Box } = given.elements as any
  const { placement } = given.render.props
  const isWidget = placement === 'widget'
  // A widget is a glance at a minimised pane: drawn still, as nothing there asks for the eye.
  const drawing: Drawing = isWidget ? { ...given, isWave: false, env: { ...given.env, isStill: true } } : given
  const kit = kitOf(drawing, drawing.width)
  if (isWidget || placement === 'inline') {
    return (
      <Box flexDirection="column" width="100%">
        {compactCard(kit, alertsOf(kit), drawing.render.props.scroll?.bodyRows ?? INLINE_ROWS, isWidget) as never}
      </Box>
    )
  }
  const column = (cards: unknown[]) => cards.filter(Boolean)
  const isWide = drawing.width >= WIDE
  const half = isWide ? kitOf(drawing, drawing.width / 2 - 1, kit.used) : kit
  const log = logCard(half, logLines(drawing, isWide ? ROWS_OF_ALL_WIDE : ROWS_OF_ALL))
  const body = isWide
    ? [
        <Box key="columns" columnGap="lg" alignItems="flex-start">
          {[
            [sessionCard(half), testsCard(half), computerCard(half, true)],
            [agentsCard(half), log],
          ].map((cards, index) => (
            <Box key={`column-${index}`} flexDirection="column" rowGap="lg" flexGrow={1} flexShrink={1} width="0%">
              {column(cards) as never}
            </Box>
          ))}
        </Box>,
      ]
    : [sessionCard(kit), agentsCard(kit), testsCard(kit), computerCard(kit), log]
  return (
    <Box flexDirection="column" rowGap="lg" width="100%">
      {column([header(kit), alertsCard(kit, alertsOf(kit)), ...body]) as never}
    </Box>
  )
}
