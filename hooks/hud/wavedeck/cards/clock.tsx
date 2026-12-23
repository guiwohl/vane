import type { ClientModule } from 'claude-code'

import { took } from '../row'

type Props = { row: string; since: number; now: number; color: string; size: 'body' | 'footnote'; isStrong?: boolean; isRight?: boolean }
type Ref = { now: number; ticks: number }

/** The terminal's clock in the cards' own face: its digits keep one width, and it stands at the end of its column without spaces. */
const Clock: ClientModule<Props, { ref: Ref }> = (props, surface) => {
  const { Box, Text } = surface.elements
  const ref = surface.state?.ref ?? { now: props.now, ticks: 0 }
  if (props.now !== ref.now) {
    ref.now = props.now
    ref.ticks = 0
  }
  if (surface.state === undefined) {
    if (props.row) surface.onPointer(e => e.type === 'down' && surface.post({ row: props.row }))
    surface.setState({ ref })
    surface.every(1000, () => {
      ref.ticks += 1
      surface.setState({ ref })
    })
  }
  return (
    <Box width="100%" height={1} alignItems="center" justifyContent={props.isRight ? 'flex-end' : 'flex-start'}>
      <Text color={props.color} size={props.size} weight={props.isStrong ? 'medium' : 'regular'} tabular wrap="clip">
        {took(ref.now - props.since + ref.ticks * 1000)}
      </Text>
    </Box>
  )
}

export default Clock
