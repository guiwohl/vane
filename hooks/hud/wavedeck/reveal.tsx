import type { ClientModule } from 'claude-code'

import { setLook, TRACK } from './look'
import type { Look } from './look'
import { mix } from './row'

type Props = { look?: Look; row: string; parts: { text: string; color: string; bold?: boolean }[]; delay: number }

const STEP_MS = 40
const STEPS = 6

const Reveal: ClientModule<Props, { step: number }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Box, Text } = surface.elements
  const ref = surface.state ?? { step: -props.delay }
  if (surface.state === undefined) {
    surface.setState(ref)
    const stop = surface.every(STEP_MS, () => {
      ref.step += 1
      if (ref.step >= STEPS || surface.isMotionReduced) stop()
      surface.setState(ref)
    })
  }
  const reveal = surface.isMotionReduced ? 1 : Math.min(1, Math.max(0, ref.step / STEPS))
  return (
    <Box>
      {props.parts.map(part => (
        <Text color={mix(TRACK, part.color, reveal)} {...(part.bold ? { bold: true } : {})}>
          {part.text}
        </Text>
      ))}
    </Box>
  )
}

export default Reveal
