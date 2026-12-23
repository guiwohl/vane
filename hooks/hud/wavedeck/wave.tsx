import type { ClientModule } from 'claude-code'

import { lightAt, lineOf } from './live'
import type { Corner, Edge } from './live'
import { setLook } from './look'
import type { Look } from './look'
import { clusterWidth, clustersOf, mix } from './row'

/** `at` is the place of the first cell on the way round, `step` the way to the next one. */
type Props = {
  look?: Look
  edge: Edge
  length: number
  at: number
  step: number
  round: number
  calm: string
  own: string
  lead: string
  corner: Corner
  joints: number[]
}

const STEP_MS = 50
/** Colours are drawn in this many levels, so that neighbours share a piece. */
const LEVELS = 32

const Wave: ClientModule<Props, { seconds: number }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Box, Text } = surface.elements
  const now = () => Date.now() / 1000
  if (surface.state === undefined) {
    surface.setState({ seconds: now() })
    surface.every(STEP_MS, () => {
      if (!surface.isMotionReduced && surface.isWindowFocused) surface.setState({ seconds: now() })
    })
  }
  const seconds = surface.state?.seconds ?? now()
  const { edge, length, corner } = props
  const isSide = edge === 'left' || edge === 'right'
  // One entry a cell: a wide character, or an emoji of several, holds its first cell, and its second is drawn by it, so stays empty.
  const words = clustersOf(props.lead).flatMap(char => (clusterWidth(char) === 2 ? [char, ''] : clusterWidth(char) === 0 ? [] : [char]))
  const parts: { text: string; color: string; isWord: boolean }[] = []
  for (let i = 0; i < length; i += 1) {
    const light = surface.isMotionReduced ? { level: 0, color: props.calm } : lightAt(props.at + i * props.step, seconds, props.round)
    const isWord = i < words.length
    const isCorner = i === (corner === 'first' ? 0 : corner === 'last' ? length - 1 : -1)
    const color = mix(isWord ? props.own : props.calm, light.color, Math.round(light.level * LEVELS) / LEVELS)
    const text = isWord ? (words[i] ?? ' ') : lineOf(edge, isCorner ? corner : '', props.joints.includes(i))
    const last = parts[parts.length - 1]
    if (last && last.color === color && last.isWord === isWord) last.text += (isSide ? '\n' : '') + text
    else parts.push({ text, color, isWord })
  }
  return (
    <Box {...(isSide ? { flexDirection: 'column' as const } : {})}>
      {parts.map(p => (
        <Text color={p.color} {...(p.isWord ? { bold: true } : {})}>
          {p.text}
        </Text>
      ))}
    </Box>
  )
}

export default Wave
