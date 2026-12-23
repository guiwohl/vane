import type { ClientModule } from 'claude-code'

import { setLook } from './look'
import type { Look } from './look'
import { mix } from './row'

type Props = { look?: Look; row: string; lead: string; low: string; light: string }
type Ref = { step: number }

const STEP_MS = 60
const SPEED = 0.6
const TAIL = 5
const LEVELS = 10

const Surge: ClientModule<Props, { ref: Ref }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Box, Text } = surface.elements
  const ref = surface.state?.ref ?? { step: 0 }
  if (surface.state === undefined) {
    if (props.row) surface.onPointer(e => e.type === 'down' && surface.post({ row: props.row }))
    surface.setState({ ref })
    surface.every(STEP_MS, () => {
      if (surface.isMotionReduced || !surface.isWindowFocused) return
      ref.step += 1
      surface.setState({ ref })
    })
  }
  const letters = [...props.lead]
  const at = (ref.step * SPEED) % (letters.length + TAIL)
  return (
    <Box>
      {letters.map((text, i) => {
        const behind = at - i
        const isLit = !surface.isMotionReduced && behind >= 0 && behind < TAIL
        const light = isLit ? Math.round((1 - behind / TAIL) ** 1.5 * LEVELS) / LEVELS : 0
        return (
          <Text bold color={mix(props.low, props.light, light)}>
            {text}
          </Text>
        )
      })}
    </Box>
  )
}

export default Surge
