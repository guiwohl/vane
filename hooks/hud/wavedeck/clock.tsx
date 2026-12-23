import type { ClientModule } from 'claude-code'

import { setLook } from './look'
import type { Look } from './look'
import { took } from './row'

type Props = { look?: Look; row: string; since: number; now: number; width: number; color: string }
type Ref = { now: number; ticks: number }

const Clock: ClientModule<Props, { ref: Ref }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Text } = surface.elements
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
  return <Text color={props.color}>{took(ref.now - props.since + ref.ticks * 1000).padStart(props.width)}</Text>
}

export default Clock
