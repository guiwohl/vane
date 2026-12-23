import { faultKey } from './core'
import { textOf } from './drawing'
import type { Drawing } from './drawing'
import { isLive } from './row'
import type { Live, Row, Seg } from './row'
import { isLabelOnly, labelPieces } from './webview'

const MODULES: Record<Live['live'], string> = {
  gauge: './gauge.tsx',
  lane: './lane.tsx',
  clock: './clock.tsx',
  wave: './wave.tsx',
  surge: './surge.tsx',
  sign: './sign.tsx',
  bars: '',
}

/** Whether a moving part must be drawn still: the surface runs none, motion is off, or the part has faulted there. */
export const isLoose = ({ render, elements, env }: Pick<Drawing, 'render' | 'elements' | 'env'>, module: string) =>
  !('Client' in elements) || env.isStill || env.faulted.has(faultKey(render.surface, module))

const moving = (drawing: Drawing, part: Live, row: string) => {
  if (part.live === 'bars' || isLoose(drawing, MODULES[part.live]) || !('Client' in drawing.elements)) return null
  const { Client } = drawing.elements
  const used = drawing.keys.get(part.key) ?? 0
  drawing.keys.set(part.key, used + 1)
  const at = { key: used === 0 ? part.key : `${part.key}~${used}`, width: part.width, height: 1, props: { ...part.props, row } }
  // The module path is a literal: the engine reads it before the code runs.
  switch (part.live) {
    case 'gauge':
      return <Client {...at} module="./gauge.tsx" />
    case 'lane':
      return <Client {...at} module="./lane.tsx" />
    case 'clock':
      return <Client {...at} module="./clock.tsx" />
    case 'wave':
      return <Client {...at} module="./wave.tsx" />
    case 'surge':
      return <Client {...at} module="./surge.tsx" />
    case 'sign':
      return <Client {...at} module="./sign.tsx" />
  }
}

/** A row as elements. With a `key` a press on it is told as `id`: the text between its moving parts is a button. */
export const pieces = (drawing: Drawing, row: Row, key = '', id = key) => {
  if (isLabelOnly(drawing)) return labelPieces(drawing, row, key, id)
  const { Box, Button } = drawing.elements
  const out: unknown[] = []
  let buttonCount = 0
  let run: Seg[] = []
  const flush = () => {
    if (run.length === 0) return
    const texts = run.map(piece => textOf(drawing, piece))
    buttonCount += 1
    const label =
      run
        .map(piece => piece.text)
        .join('')
        .trim() || key
    out.push(
      key !== '' ? (
        <Button key={buttonCount === 1 ? key : `${key}:${buttonCount}`} plain label={label} onPress={() => drawing.env.press(id)}>
          {texts}
        </Button>
      ) : (
        <Box flexShrink={0}>{texts}</Box>
      ),
    )
    run = []
  }
  for (const piece of row) {
    const part = isLive(piece) ? moving(drawing, piece, id) : null
    if (part) {
      flush()
      out.push(<Box flexShrink={0}>{part}</Box>)
    } else run.push(...(isLive(piece) ? piece.still : [piece]))
  }
  flush()
  return out as never
}
