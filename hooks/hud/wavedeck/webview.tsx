import { barsPicture } from './bars'
import type { BarCell } from './bars'
import { textOf } from './drawing'
import type { Built, Drawing, Elements, Head, Panel } from './drawing'
import { EDGE } from './look'
import { isLive, seg, shortenRow, widthOf } from './row'
import type { Live, Row, Seg } from './row'
import { tr } from './text'

/** VS Code and the phones draw a Button's label alone: there a row is drawn as text, and its name is the button, with
 * chrome, as Flightdeck's filters are. Nor do they run surface modules: `ui.resolve` still answers a `Client`
 * there, which draws as an empty Box, so the moving parts, the details that unfold among them, would leave blank rows.
 * Their face is proportional (VS Code draws no `mono`), so no frame drawn in characters lines up: every section is a Box the
 * surface frames itself, as Flightdeck draws its panels. */
const LABEL_ONLY = new Set(['vscode', 'mobile'])

export const isLabelOnly = (drawing: Drawing) => LABEL_ONLY.has(drawing.render.surface)

/** The elements a surface really draws: without `Client` where it runs no surface module, so every part is drawn still. */
export const drawnElements = (surface: string, elements: Elements): Elements => {
  if (!LABEL_ONLY.has(surface) || !('Client' in elements)) return elements
  const { Client: _, ...rest } = elements
  return rest as Elements
}

/** A piece of a row where the face is proportional and its signs come from wider faces: words stay one
 * text, which the fixed width of their column holds; a piece without a letter or a digit (an icon and its space, a bar, a
 * chart, a lane) is art drawn in cells, one Box each, so that it keeps its length. A sign is clipped to its cell only where
 * another sign follows it (a bar, a chart); before a space or at the end it may reach into the next cell. */
export const gridParts = (text: string): { text: string; isCell: boolean; isClipped?: boolean }[] => {
  if (/[\p{L}\p{N}]/u.test(text)) return [{ text, isCell: false }]
  const chars = [...text]
  return chars.map((char, index) => ({ text: char, isCell: true, isClipped: char !== ' ' && (chars[index + 1] ?? ' ') !== ' ' }))
}

/** A row's height in CSS pixels where the face is proportional: a chart's rows meet without the gap its blocks leave. */
const ROW_PIXELS = 18

const barsBox = (drawing: Drawing, part: Live) => {
  const { Box, Svg } = drawing.elements as Extract<Elements, { Svg: unknown }>
  const cells = (part.props.cells ?? []) as BarCell[]
  const peak = Math.round(Math.max(0, ...cells.map(cell => cell.fill)) * 100)
  return (
    <Box width={part.width} flexShrink={0} overflow="hidden">
      <Svg
        source={barsPicture(cells)}
        alt={tr().frame.chartAlt(cells.length, peak)}
        height={ROW_PIXELS * Number(part.props.rows ?? 1)}
      />
    </Box>
  )
}

/** A piece of text stands in a Box at least as wide as its cells, so that the columns of a section line up as they do on the
 * terminal. A number after spaces stands flush right, as its column reads. */
const span = (drawing: Drawing, piece: Seg) => {
  const { Box } = drawing.elements
  return (piece.text.match(/ *[^ ]+(?: [^ ]+)* */g) ?? [piece.text]).map(chunk => {
    const cells = widthOf(chunk)
    const lead = /^ */.exec(chunk)?.[0].length ?? 0
    const core = chunk.trim()
    const tail = cells - lead - widthOf(core)
    if (core === '') return <Box width={cells} flexShrink={0} />
    if (lead > 0 && /^[\p{N}+\-−$]/u.test(core))
      return (
        <Box minWidth={cells} flexShrink={0} justifyContent="flex-end">
          {textOf(drawing, piece, core)}
          {tail > 0 ? <Box width={tail} flexShrink={0} /> : null}
        </Box>
      )
    return (
      <Box minWidth={cells} flexShrink={0}>
        {lead > 0 ? <Box width={lead} flexShrink={0} /> : null}
        {textOf(drawing, piece, core)}
      </Box>
    )
  })
}

/** A sign the face lacks (a bar's square, a chart's eighth, an icon) is drawn from another, wider face and pushes the rest of
 * its row off: each sign of a piece of art stands in a cell of its own, as the engine advises. */
const textsOf = (drawing: Drawing, piece: Seg) => {
  const { Box } = drawing.elements
  return gridParts(piece.text).flatMap(part =>
    part.isCell
      ? [
          <Box width={1} flexShrink={0} {...(part.isClipped ? { overflow: 'hidden' as const } : {})}>
            {textOf(drawing, piece, part.text)}
          </Box>,
        ]
      : span(drawing, piece),
  )
}

/** The cells a button's chrome takes around its label: about two on VS Code, and two more to keep it off what follows. */
const CHROME = 4

const BEFORE_NAME = /^[^\p{L}\p{N}]*/u

/** The cells the name's chip needs past its piece of the row, which the row gives up at its end: the same on every row whose
 * name leaves a space in its piece (a padded column), so that the next column still starts at one place. */
const chipNeed = (text: string) => {
  const name = text.replace(BEFORE_NAME, '')
  return Math.max(CHROME - 1, [...text.trim().replace(BEFORE_NAME, '')].length + CHROME - [...name].length)
}

/** A row as text. With a `key` its name (its first piece with a word) is the chip that takes the row's press. */
export const labelPieces = (drawing: Drawing, given: Row, key: string, id: string) => {
  const { Box, Button } = drawing.elements
  const name = key === '' ? -1 : given.findIndex(piece => !isLive(piece) && /[\p{L}]/u.test(piece.text))
  const named = given[name]
  // The row gives up the cells the chip's chrome takes, so that it still fits.
  const need = named && !isLive(named) ? chipNeed(named.text) : 0
  const row = need > 0 ? shortenRow(given, need, name, true) : given
  const out: unknown[] = []
  let run: Seg[] = []
  let hasChip = key === ''
  /** What stands before the name's first word (a branch of the agents' tree) and the spaces after it stay text. */
  const chip = (piece: Seg) => {
    hasChip = true
    const before = BEFORE_NAME.exec(piece.text)?.[0] ?? ''
    // The chip stands in the cells of the name and the spaces after it, and those the row gave up: the next column
    // starts where it does on the other rows.
    const cells = widthOf(piece.text) - widthOf(before) + need
    return [
      ...(before ? textsOf(drawing, { ...piece, text: before }) : []),
      <Box minWidth={cells} flexShrink={0}>
        {/* Not `plain`: with chrome, as a button looks at once (a plain one VS Code draws as a link). */}
        <Button key={key} label={piece.text.slice(before.length).trimEnd()} onPress={() => drawing.env.press(id)} />
      </Box>,
    ]
  }
  const flush = () => {
    if (run.length === 0) return
    const chipAt = hasChip ? -1 : run.findIndex(piece => /[\p{L}]/u.test(piece.text))
    out.push(
      <Box flexShrink={0} flexWrap="nowrap">
        {run.flatMap((piece, index) => (index === chipAt ? chip(piece) : textsOf(drawing, piece)))}
      </Box>,
    )
    run = []
  }
  for (const piece of row) {
    if (isLive(piece) && piece.live === 'bars') {
      flush()
      out.push(barsBox(drawing, piece))
    } else run.push(...(isLive(piece) ? piece.still : [piece]))
  }
  flush()
  return out as never
}

/** A row in its section's box, whose border stands where the sides of the frame are elsewhere: two cells narrower. */
export const labelInside = ({ drawing, width, padding, innerWidth }: Panel, content: unknown, mark: unknown) => {
  const { Box } = drawing.elements
  return (
    <Box width={width - 2} flexWrap="nowrap">
      <Box width={padding} flexShrink={0}>
        {mark as never}
      </Box>
      <Box width={innerWidth} flexShrink={0} overflow="hidden">
        {content as never}
      </Box>
      <Box width={padding} flexShrink={0} />
    </Box>
  )
}

/** The first row of the section's own box: the name at the left, what it sums up at the right. No wrap: off the terminal a
 * row of Boxes wraps. */
export const labelHeading = ({ drawing, width, padding }: Panel, { title, icon, color, right }: Head) => {
  const { Box } = drawing.elements
  return (
    <Box width={width - 2} flexWrap="nowrap">
      {labelPieces(drawing, [seg(' '.repeat(padding), EDGE), seg(`${icon} `, color), seg(`${title} `, color, true)], '', '')}
      <Box flexGrow={1} />
      {labelPieces(drawing, right.length > 0 ? [...right, seg(' '.repeat(padding))] : [], '', '')}
    </Box>
  )
}

/** The heading above the prompt. A line counted in cells is not the room it was counted for where the face is proportional:
 * it grows to fill what its row leaves, cut where the room ends. */
export const labelBareHeading = ({ drawing, width }: Panel, { title, icon, color, right }: Head) => {
  const { Box, Text } = drawing.elements
  return (
    <Box width={width} flexWrap="nowrap">
      {labelPieces(drawing, [seg(`${icon} `, color), seg(`${title} `, color, true)], '', '')}
      <Box flexGrow={1} flexShrink={1} minWidth={0} overflow="hidden">
        <Text color={EDGE} wrap="clip">
          {'─'.repeat(width)}
        </Text>
      </Box>
      {labelPieces(drawing, right.length > 0 ? [seg(' '), ...right] : [], '', '')}
    </Box>
  )
}

/** Each section in a box of its own, with the colour of its heading. */
export const labelSections = (drawing: Drawing, { headings, width, bottomOf }: Built, rows: unknown[]) => {
  const { Box } = drawing.elements
  const sections = rows.reduce<unknown[][]>((out, row) => {
    if (headings.has(row) || out.length === 0) out.push([row])
    else out[out.length - 1]?.push(row)
    return out
  }, [])
  return (
    <Box flexDirection="column" rowGap="xs" width={width} flexShrink={0} mono>
      {sections.map(section => (
        <Box flexDirection="column" borderStyle="round" borderColor={headings.get(section[0]) ?? EDGE} width={width} flexShrink={0}>
          {section as never}
        </Box>
      ))}
      {bottomOf(null, 0) as never}
    </Box>
  )
}
