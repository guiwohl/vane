import type { Built, Drawing, Elements, Head, Panel } from './drawing'
import { EDGE, CLAUDE } from './look'
import { lineOf, waveOf } from './live'
import type { Corner, Ring } from './live'
import { pieces } from './pieces'
import { cut, fitRow, glow, lengthOf, merged, mix, seg, widthOf } from './row'
import type { Ink, Row, Seg } from './row'
import { isLabelOnly, labelBareHeading, labelHeading, labelInside, labelSections } from './webview'

export { TITLE } from './drawing'
export type { Drawing, Env } from './drawing'
export { isLoose } from './pieces'

type ClientElements = Extract<Elements, { Client: unknown }>

const sideOf = (panel: Panel) => (panel.drawing.isWave ? '' : '│')

/** `mark` stands in the first padding cell at the left of the row, next to the frame, so that it costs no column. */
export const inside = (panel: Panel, content: unknown, mark: unknown = null) => {
  const { Box, Text } = panel.drawing.elements
  const { width, padding, innerWidth } = panel
  if (panel.isBare) return <Box width={width}>{content as never}</Box>
  if (isLabelOnly(panel.drawing)) return labelInside(panel, content, mark)
  const side = sideOf(panel)
  return (
    <Box width={panel.drawing.isWave ? width - 2 : width}>
      <Box flexShrink={0}>
        <Text color={EDGE}>{side}</Text>
        {(mark ?? <Text> </Text>) as never}
        <Text>{' '.repeat(padding - 1)}</Text>
      </Box>
      <Box width={innerWidth} flexShrink={0} overflow="hidden">
        {content as never}
      </Box>
      <Box flexShrink={0}>
        <Text color={EDGE}>{`${' '.repeat(padding)}${side}`}</Text>
      </Box>
    </Box>
  )
}

export const line = (panel: Panel, row: Row) => {
  const { Box } = panel.drawing.elements
  return inside(panel, <Box>{pieces(panel.drawing, fitRow(row, panel.innerWidth))}</Box>)
}

export const headRoom = (panel: Panel, title: string) =>
  panel.isBare ? panel.width - widthOf(title) - 5 : panel.width - 2 * panel.padding - widthOf(title) - 7

const ending = (panel: Panel, corner: string) => `${'─'.repeat(panel.padding - 1)}${corner}`

const headingCorners = (isWave: boolean, isFirst: boolean): [string, string] => {
  if (isWave) return ['', '']
  return isFirst ? ['╭', '╮'] : ['├', '┤']
}

/** The rule after a title starts in the colour of its section and fades into the frame. */
const FADE_CELLS = 18
const ruleOf = (length: number, color: Ink): Seg[] =>
  merged(Array.from({ length }, (_, cell) => seg('─', glow(mix(EDGE, color, 0.75), EDGE, cell / Math.min(FADE_CELLS, length)))))

const headingRow = (panel: Panel, { title, icon, color, right }: Head, rightWidth: number, isFirst: boolean) => {
  const { Box } = panel.drawing.elements
  const { width, padding } = panel
  const { isWave } = panel.drawing
  const fill = Math.max(0, width - 2 * padding - widthOf(title) - 5 - rightWidth)
  const [start, end] = headingCorners(isWave, isFirst)
  const tail = [...(right.length > 0 ? [seg(' '), ...right, seg(' ')] : [seg('─', EDGE)]), seg(ending(panel, end), EDGE)]
  return (
    <Box width={isWave ? width - 2 : width}>
      {pieces(panel.drawing, [
        seg(`${start}${'─'.repeat(padding - 1)} `, EDGE),
        seg(`${icon} `, color),
        seg(`${title} `, color, true),
        ...ruleOf(fill, color),
        ...tail,
      ])}
    </Box>
  )
}

export const heading = (panel: Panel, given: Head, isFirst: boolean) => {
  const rightWidth = given.right.length > 0 ? lengthOf(given.right) + 1 : 0
  // A name longer than its room, as a translation can be, is cut: the heading never runs past the frame.
  const head = { ...given, title: cut(given.title, panel.width - 2 * panel.padding - 5 - rightWidth) }
  const row = isLabelOnly(panel.drawing) ? labelHeading(panel, head) : headingRow(panel, head, rightWidth, isFirst)
  panel.headings.set(row, head.color)
  return row
}

/** The heading above the prompt, where the pane has no frame of its own. */
export const bareHeading = (panel: Panel, head: Head) => {
  const { drawing, width } = panel
  if (isLabelOnly(drawing)) return labelBareHeading(panel, head)
  const { title, icon, color, right } = head
  const tail = right.length > 0 ? [seg(' '), ...right] : []
  const rightWidth = lengthOf(tail)
  if (!drawing.isWave) {
    const rule = ruleOf(Math.max(0, width - widthOf(title) - 3 - rightWidth), color)
    return pieces(drawing, [seg(`${icon} `, color), seg(`${title} `, color, true), ...rule, ...tail])
  }
  const ring = { width, rows: 0 }
  const to = width - rightWidth
  return pieces(drawing, [seg(`${icon} `, color), waveOf('top', 2, Math.max(1, to - 2), ring, color, { words: `${title} ` }), ...tail])
}

export const crest = (panel: Panel, { title, icon, color, right }: Head, ring: Ring, offset: number) => {
  const { Box } = panel.drawing.elements
  const { width, padding } = panel
  const from = padding + 3
  const rightWidth = right.length > 0 ? lengthOf(right) + 2 : 0
  const to = Math.max(from, width - padding - rightWidth)
  title = cut(title, to - from - 1)
  return (
    <Box width={width}>
      {pieces(panel.drawing, [
        waveOf('top', offset, padding, ring, color, { corner: 'first' }),
        seg(` ${icon} `, color),
        waveOf('top', offset + from, to - from, ring, color, { words: `${title} ` }),
        ...(right.length > 0 ? [seg(' '), ...right, seg(' ')] : []),
        waveOf('top', offset + width - padding, padding, ring, color, { corner: 'last' }),
      ])}
    </Box>
  )
}

const waveBit = (panel: Panel, ring: Ring | null, start: number, length: number, still: string, corner: Corner = '') => {
  if (!ring) return <panel.drawing.elements.Text color={EDGE}>{still}</panel.drawing.elements.Text>
  return pieces(panel.drawing, [waveOf('bottom', start, length, ring, CLAUDE, { corner })])
}

export const bottomOf = (panel: Panel, ring: Ring | null, offset: number) => {
  if (isLabelOnly(panel.drawing)) return null
  const { Box, Text } = panel.drawing.elements
  const { width } = panel
  if (!ring) return <Text color={EDGE}>{`╰${'─'.repeat(width - 2)}╯`}</Text>
  return (
    <Box width={width}>
      {waveBit(panel, ring, offset, 1, '', 'first')}
      {waveBit(panel, ring, offset + 1, width - 2, '')}
      {waveBit(panel, ring, offset + width - 1, 1, '', 'last')}
    </Box>
  )
}

export const drawnBare = (drawing: Drawing, { body, width }: Built) => (
  <drawing.elements.Box flexDirection="column" width={width} flexShrink={0} mono>
    {body as never}
  </drawing.elements.Box>
)

const sideEdge = (drawing: Drawing, name: 'left' | 'right', ring: Ring, joints: number[], isOuter: boolean) => {
  const { Text } = drawing.elements
  const { Client } = drawing.elements as ClientElements
  if (!isOuter)
    return <Text color={EDGE}>{Array.from({ length: ring.rows }, (_, i) => lineOf(name, '', joints.includes(i))).join('\n')}</Text>
  const { key, props } = waveOf(name, 0, ring.rows, ring, CLAUDE, { joints })
  return <Client key={key} width={1} height={ring.rows} props={props} module="./wave.tsx" />
}

/** Both panels of a wide pane are one frame for the light: `frameWidth` is its width, and the edges between them stay calm. */
export const drawn = (drawing: Drawing, built: Built, height = 0, offset = 0, frameWidth = built.width) => {
  const { Box, Text } = drawing.elements
  const { width, headings } = built
  const rows = [...built.body, ...Array.from({ length: Math.max(0, height - built.body.length) }, () => built.inside(<Text> </Text>))]
  if (isLabelOnly(drawing)) return labelSections(drawing, built, rows)
  if (!drawing.isWave) {
    return (
      <Box flexDirection="column" width={width} flexShrink={0} mono>
        {rows as never}
        {built.bottomOf(null, offset) as never}
      </Box>
    )
  }
  const ring = { width: frameWidth, rows: rows.length - 1 }
  const joints = rows.slice(1).flatMap((row, index) => (headings.has(row) ? [index] : []))
  return (
    <Box flexDirection="column" width={width} flexShrink={0} mono>
      {built.crest(ring, offset) as never}
      <Box width={width}>
        <Box width={1} flexShrink={0}>
          {sideEdge(drawing, 'left', ring, joints, offset === 0)}
        </Box>
        <Box flexDirection="column" width={width - 2} flexShrink={0}>
          {rows.slice(1) as never}
        </Box>
        <Box width={1} flexShrink={0}>
          {sideEdge(drawing, 'right', ring, joints, offset + width === frameWidth)}
        </Box>
      </Box>
      {built.bottomOf(ring, offset) as never}
    </Box>
  )
}
