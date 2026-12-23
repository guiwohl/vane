import type { ClientModule } from 'claude-code'

import { setLook, TRACK } from './look'
import type { Look } from './look'
import { mix } from './row'

type Props = { look?: Look; row: string; from: number; to: number; width: number; color: string; light: string; glyph: string }

/**
 * An agent's lane: the time it has run, on the track of the whole. It does not move: the sign before it already says that the
 * agent is alive, and a light running down every lane drew the eye three times for one fact. Its head is a touch brighter.
 */
const Lane: ClientModule<Props, { isSet: boolean }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Box, Text } = surface.elements
  if (surface.state === undefined) {
    if (props.row) surface.onPointer(e => e.type === 'down' && surface.post({ row: props.row }))
    surface.setState({ isSet: true })
  }
  const parts: { text: string; color: string }[] = []
  for (let i = 0; i < props.width; i += 1) {
    const isLit = i >= props.from && i < props.to
    const isHead = isLit && i === props.to - 1 && props.to - props.from > 1
    const color = !isLit ? TRACK : isHead ? mix(props.light, props.color, 0.6) : props.color
    const text = isLit ? props.glyph : '─'
    const last = parts[parts.length - 1]
    if (last && last.color === color && last.text.endsWith(text)) last.text += text
    else parts.push({ text, color })
  }
  return (
    <Box>
      {parts.map(part => (
        <Text color={part.color}>{part.text}</Text>
      ))}
    </Box>
  )
}

export default Lane
