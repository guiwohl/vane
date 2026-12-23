import type { ClientModule } from 'claude-code'

import { cellsOf } from './bars'
import { setLook } from './look'
import type { Look } from './look'

type Props = {
  look?: Look
  row: string
  pct: number
  width: number
  ink: string
  mark: number | null
  isAhead?: boolean
}
type Ref = { from: number; to: number; step: number; breath: number; left: number; stop: (() => void) | null }

const STEP_MS = 50
const STEPS = 10
const BREATH = 36
const BREATHES_FROM = 90
/** Breaths when a gauge crosses 90%; then it stands still, and its red carries on saying it. */
const BREATHS = 3
const levelOf = (ref: Ref) => ref.to + (ref.from - ref.to) * (1 - ref.step / STEPS) ** 3

const Gauge: ClientModule<Props, { ref: Ref }> = (props, surface) => {
  if (props.look) setLook(props.look)
  const { Box, Text } = surface.elements
  const ref: Ref = surface.state?.ref ?? {
    from: 0,
    to: props.pct,
    step: 0,
    breath: 0,
    left: props.pct >= BREATHES_FROM ? BREATHS * BREATH : 0,
    stop: null,
  }
  if (props.pct !== ref.to) {
    if (props.pct >= BREATHES_FROM && ref.to < BREATHES_FROM) {
      ref.left = BREATHS * BREATH
      ref.breath = 0
    }
    ref.from = levelOf(ref)
    ref.to = props.pct
    ref.step = 0
  }
  if (surface.isMotionReduced) {
    ref.step = STEPS
    ref.left = 0
  }
  if (surface.state === undefined) {
    if (props.row) surface.onPointer(e => e.type === 'down' && surface.post({ row: props.row }))
    surface.setState({ ref })
  }
  // No timer while the gauge is still: about 8 gauges each ticking 20 times a second did nothing most of the time.
  const isMoving = () => ref.step < STEPS || ref.left > 0
  if (ref.stop === null && isMoving()) {
    ref.stop = surface.every(STEP_MS, () => {
      if (ref.step < STEPS) ref.step += 1
      else if (ref.left > 0) {
        if (!surface.isWindowFocused) return
        ref.left -= 1
        ref.breath = (ref.breath + 1) % BREATH
        if (ref.breath % 3 !== 0 && ref.left > 0) return
      }
      if (!isMoving()) {
        ref.stop?.()
        ref.stop = null
      }
      surface.setState({ ref })
    })
  }
  const dim = ref.left > 0 ? (1 - Math.cos((ref.breath / BREATH) * 2 * Math.PI)) / 2 : 0
  return (
    <Box>
      {cellsOf(levelOf(ref), props.width, props.ink, dim, props.mark, props.isAhead).map(cell => (
        <Text color={cell.color} {...(cell.bold ? { bold: true } : {})}>
          {cell.text}
        </Text>
      ))}
    </Box>
  )
}

export default Gauge
