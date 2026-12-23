import type { Drawing } from '../frame'
import { isLoose } from '../frame'
import { COLORS, GLYPH, ICON, QUIET } from '../look'
import { fittingPaths, isLive, mix, took, widthOf } from '../row'
import type { Ink, Item, Live, Row, Seg } from '../row'
import { tr } from '../text'
import { BOXED_BUTTONS } from './boxed'
import { areaPicture, barPicture, checksPicture, checksWidth, dotPicture, iconPicture, isAhead, lanePicture, lightPicture, ringPicture } from './pictures'
import type { Share } from './pictures'

/** No border to see, but its room and its round corners. `transparent` would draw in the colour of the text. */
export const CLEAR = '#00000000'
/** A grey for lines that stand outside a card, where the app's own ground may be light or dark. */
export const MID_GREY = '#808080'

/** One column of the pane, in the app's pixels: near enough to choose what fits, never to place anything. */
const PX_PER_COLUMN = 7.6
/** How wide characters of a sans face are, in shares of its size, a little more than they take: what is said to fit does. The app
 * tells no widths, so this only chooses between a longer and a shorter form; the place itself is the app's to lay out. */
const EM: [RegExp, number][] = [
  [/[\s.,:;·'’|!ilіїІЇ]/u, 0.29],
  [/[/()\-…r-t]/u, 0.42],
  [/[\u2e80-\u9fff\uac00-\ud7a3\uff00-\uff60→×%MWЖМШЩЮ]/u, 1],
  [/[mwжмфшщю]/u, 0.89],
  [/\p{Lu}/u, 0.69],
]
const REST_EM = 0.57

type Size = 'caption' | 'footnote' | 'body' | 'heading' | 'title'
const SIZES: Record<Size, number> = { caption: 12, footnote: 13, body: 14, heading: 15, title: 22 }

export const pxOf = (text: string, size: Size = 'body') => [...text].reduce((sum, char) => sum + (EM.find(([kind]) => kind.test(char))?.[1] ?? REST_EM), 0) * SIZES[size]
export const rowText = (row: Row) => row.map(piece => (isLive(piece) ? '' : piece.text)).join('')

/** What every part of a card is built with: the elements, and the room of the card it stands in. */
export type Kit = {
  drawing: Drawing
  /** The card's width in columns of the pane. */
  columns: number
  /** The room inside the card in pixels. */
  px: number
  /** How often each key was used: a tree takes each once. */
  used: Map<string, number>
  isBoxed: boolean
}

export const kitOf = (drawing: Drawing, columns: number, used = new Map<string, number>()): Kit => ({
  drawing,
  columns,
  px: columns * PX_PER_COLUMN - EDGES_PX,
  used,
  isBoxed: !drawing.env.faulted.has(BOXED_BUTTONS),
})

/** The room at both ends of a row, in the app's cells: what it says stands as far from the left edge of its zone as from the right,
 * where the mark has its column. */
export const EDGE = 1.5
/** From a card's edges to what it says: its border and padding, then the row's border and both its ends. */
const EDGES_PX = 39
/** A row is wider than what it says by its border and both its ends. */
export const ROW_PX = 25

// The app's elements; the types of the surfaces differ in what they take, and a desktop takes all that is used here.
const elementsOf = (kit: Kit) => kit.drawing.elements as any

const once = (kit: Kit, key: string) => {
  const count = kit.used.get(key) ?? 0
  kit.used.set(key, count + 1)
  return count === 0 ? key : `${key}~${count}`
}

/** The palette on a card. The quiet words of the terminal are too faint on the card's ground at this size. */
export const inks = () => ({ ...COLORS, quiet: mix(COLORS.quiet, COLORS.text, 0.15) })

/** The ink of words. On the light set green and yellow read on the card itself, but not on the tint of an open row or an alert. */
const inkOf = (color: Ink): Ink => {
  if (color === QUIET) return inks().quiet
  const isLight = COLORS.card > COLORS.text
  return isLight && (color === COLORS.good || color === COLORS.warn) ? mix(color, COLORS.text, 0.15) : color
}

// ---------------------------------------------------------------- text and pictures

type TextLook = { color?: Ink; size?: Size; weight?: 'regular' | 'medium' | 'semibold'; isWhole?: boolean; dimColor?: boolean; hover?: { color: Ink } }

/** One line. It is cut where its place ends, but for a number (`isWhole`), whose place never shrinks. */
export const text = (kit: Kit, words: unknown, { isWhole = false, color, ...look }: TextLook = {}) => {
  const { Text } = elementsOf(kit)
  return (
    <Text {...look} {...(color === undefined ? {} : { color: inkOf(color) })} tabular wrap={isWhole ? 'clip' : 'truncate-end'}>
      {words as never}
    </Text>
  )
}

/** The pieces of a row as one line in their own colours. */
export const segs = (kit: Kit, row: Row, look: TextLook = {}) => {
  const { Text } = elementsOf(kit)
  const pieces = row.filter((piece): piece is Seg => !isLive(piece))
  return text(
    kit,
    pieces.map((piece, index) => (
      <Text key={`seg-${index}`} color={inkOf(piece.color)} {...(piece.bold ? { weight: 'semibold' } : {})}>
        {piece.text}
      </Text>
    )),
    look,
  )
}

export const icon = (kit: Kit, name: Parameters<typeof iconPicture>[0], color: Ink, size = 14) => picture(kit, iconPicture(name, color, size), size, size)

const picture = (kit: Kit, source: string, width: number, height: number, alt = '') => {
  const { Box, Svg } = elementsOf(kit)
  return (
    <Box flexShrink={0} alignItems="center">
      <Svg source={source} alt={alt} width={width} height={height} />
    </Box>
  )
}

/** An image far wider than any slot: the app holds it to the width of its place. */
const FILLING = 4096

const filling = (kit: Kit, source: string, height: number, alt = '') => {
  const { Box, Svg } = elementsOf(kit)
  return (
    <Box flexGrow={1} flexShrink={1} width="0%" alignItems="center">
      <Svg source={source} alt={alt} width={FILLING} height={height} />
    </Box>
  )
}

export const ring = (kit: Kit, share: Share, size: number, alt: string, thick?: number) => picture(kit, ringPicture(share, size, thick), size, size, alt)
export const meter = (kit: Kit, share: Share, alt = '') => filling(kit, barPicture(share), 6, alt)
export const lane = (kit: Kit, from: number, to: number, color: Ink) => filling(kit, lanePicture(from, to, color), 4)
export const area = (kit: Kit, values: number[], color: Ink, height: number, alt: string) => {
  const { Svg } = elementsOf(kit)
  return <Svg source={areaPicture(values, color, height)} alt={alt} width={FILLING} height={height} />
}
export const strip = (kit: Kit, recent: Parameters<typeof checksPicture>[0]) =>
  picture(kit, checksPicture(recent), checksWidth(recent.length), 14, tr().cards.lastChecks(recent.length))
export const dot = (kit: Kit, color: Ink) => picture(kit, dotPicture(color, kit.drawing.env.isStill), 12, 12)

/** The number of a share: yellow where it is used ahead of the time, red where it nearly ran out. */
export const numberInk = (share: Share, isQuiet = false): Ink => {
  if (share.ink === COLORS.bad || share.ink === COLORS.warn) return share.ink
  if (isAhead(share)) return COLORS.warn
  return isQuiet ? COLORS.label : COLORS.text
}

// ---------------------------------------------------------------- places

/** The rest of a row; what is in it is cut. */
export const grow = (kit: Kit, children: unknown, props: Record<string, unknown> = {}) => {
  const { Box } = elementsOf(kit)
  return (
    <Box flexGrow={1} flexShrink={1} width="0%" overflow="hidden" alignItems="center" {...props}>
      {children as never}
    </Box>
  )
}

/** A column of a table: as wide in each of its rows. */
export const cell = (kit: Kit, width: number | string, children: unknown, isRight = false) => {
  const { Box } = elementsOf(kit)
  return (
    <Box width={width} flexShrink={0} alignItems="center" {...(isRight ? { justifyContent: 'flex-end' } : {})}>
      {children as never}
    </Box>
  )
}

/** The cells of the app's `0` that words of `size` take, with a little air. */
export const cellsFor = (words: string[], size: Size = 'body') => Math.ceil((Math.max(0, ...words.map(word => pxOf(word, size))) / 7.5) * 2) / 2

/** The mark of a row, seen under the pointer and while the row is open. */
export const openMark = (kit: Kit, item: Pick<Item, 'key' | 'block' | 'more'>) => mark(kit, isOpen(kit, item), item.more !== null)

const mark = (kit: Kit, isRowOpen: boolean, canOpen: boolean) => {
  const { Text } = elementsOf(kit)
  if (isRowOpen) return icon(kit, 'open', inks().quiet, 9)
  return canOpen ? (
    <Text color={CLEAR} size="footnote" hover={{ color: inks().quiet }}>
      ›
    </Text>
  ) : null
}

// ---------------------------------------------------------------- rows

const idOf = (item: Pick<Item, 'key' | 'block'>) => item.block?.id ?? item.key

export const isOpen = (kit: Kit, item: Pick<Item, 'key' | 'block' | 'more'>) => item.more !== null && kit.drawing.unfolded === idOf(item)

/** `named` wraps the row's name: where Claude Code takes no Box inside a Button, the name alone is the button. */
type Draw = (named: (name: unknown) => unknown) => unknown

type RowLook = {
  /** What a reader that cannot see the row hears. */
  label: string
  /** In half lines, above and under what the row says. */
  air?: number
  alignItems?: 'center' | 'flex-start'
  /** A part that moves, in a place the row leaves free: it stands outside the button, under it. */
  over?: unknown
  /** In a line of several, as wide as what it says. */
  isInLine?: boolean
  /** The row draws its mark itself (`openMark`), where a column for it would take room from what it says. */
  hasOwnMark?: boolean
  /** The end of such a row, where it is not as wide as the others. */
  ownEnd?: number
}

/** The name's button has the app's chrome around it, 6px a side: the name stands where it stood. */
export const CHROME = -0.8

/**
 * A row of a card that a press unfolds, over its whole width. The app lights a button under the pointer by itself, right to the
 * button's edges. So the button holds all of the row, its ends too, and nothing here draws a second light of another size.
 */
export const row = (kit: Kit, item: Pick<Item, 'key' | 'block' | 'more'>, { label, air = 0.3, alignItems = 'center', over = null, isInLine = false, hasOwnMark = false, ownEnd = EDGE }: RowLook, draw: Draw) => {
  const { Box, Button } = elementsOf(kit)
  const { env } = kit.drawing
  const id = idOf(item)
  const key = once(kit, id)
  const canOpen = item.more !== null
  const isRowOpen = isOpen(kit, item)
  const onPress = () => env.press(id)
  const named = (name: unknown) =>
    canOpen && !kit.isBoxed ? (
      <Box marginLeft={CHROME} marginRight={CHROME} flexShrink={1} overflow="hidden">
        <Button key={key} plain label={label} onPress={onPress}>
          {name as never}
        </Button>
      </Box>
    ) : (
      name
    )
  const body = (
    <Box alignItems={alignItems} paddingY={air} paddingLeft={EDGE} flexGrow={1} minWidth={0}>
      {draw(named) as never}
      {hasOwnMark ? (
        <Box width={ownEnd} flexShrink={0} />
      ) : (
        <Box width={EDGE} flexShrink={0} justifyContent="center" alignItems="center">
          {mark(kit, isRowOpen, canOpen) as never}
        </Box>
      )}
    </Box>
  )
  const place = isInLine ? { flexShrink: 1, minWidth: 0 } : {}
  const button = () => (
    <Button key={key} plain label={label} onPress={onPress}>
      {body}
    </Button>
  )
  return (
    <Box
      key={`row-${key}`}
      flexDirection="column"
      borderStyle="round"
      borderColor={CLEAR}
      padding={0}
      {...(isRowOpen ? { backgroundColor: well() } : {})}
      {...place}
    >
      {over as never}
      {!canOpen || !kit.isBoxed ? (
        body
      ) : over ? (
        // The empty positioned Box makes the app position the one around it, above the part that moves: the button is whole there too.
        <Box flexDirection="column">
          <Box position="absolute" width={0} height={0} />
          {button()}
        </Box>
      ) : (
        button()
      )}
    </Box>
  )
}

/** The ground of what is open: a step off the card's own. */
const well = () => mix(COLORS.card, COLORS.text, 0.05)

/** What is no row (a title, a hairline, a quiet line) with the edges of one. */
export const inset = (kit: Kit, children: unknown, props: Record<string, unknown> = {}) => {
  const { Box } = elementsOf(kit)
  return (
    <Box borderStyle="round" borderColor={CLEAR} padding={0} paddingX={EDGE} alignItems="center" {...props}>
      {children as never}
    </Box>
  )
}

export const quietLine = (kit: Kit, words: string, color = inks().quiet) =>
  inset(kit, grow(kit, text(kit, words, { color, size: 'footnote' })), { paddingTop: 0.4, paddingBottom: 0.4 })

// ---------------------------------------------------------------- what moves

/** A clock that ticks by itself, or null where nothing may move: then the caller writes the time. */
export const clock = (
  kit: Kit,
  key: string,
  since: number,
  width: number,
  { color, size, isStrong, isRight, row: pressed = '' }: { color: Ink; size: 'body' | 'footnote'; isStrong?: boolean; isRight?: boolean; row?: string },
) => {
  const { Client } = elementsOf(kit)
  const { drawing } = kit
  if (isLoose(drawing, 'clock.tsx')) return null
  const props = { row: pressed, since, now: drawing.now, color, size, isStrong: isStrong ?? false, isRight: isRight ?? false }
  return <Client key={once(kit, `clock-${key}`)} width={width} height={1} props={props} module="./clock.tsx" />
}

/** The cells a clock takes until the pane is drawn again. */
export const clockWidth = (since: number, now: number) => took(now - since + 60_000).length

// ---------------------------------------------------------------- what a press unfolds

/** The name of a fact stands in a column of its own, as wide in all details. */
const NAME_CELLS = 14

const ICON_MARKS = (): Record<string, Parameters<typeof iconPicture>[0]> => ({
  [ICON.done]: 'done',
  [ICON.failed]: 'failed',
  [ICON.stopped]: 'stopped',
  [ICON.running]: 'running',
})

const SQUARE_MARKS = () => [GLYPH.square, ICON.approved, ICON.pending]

/** A mark stands in the middle of its line of text, in a column of its own. */
const MARK_CELLS = 2
const TEXT_LINE = 0.85

const onLine = (kit: Kit, width: number, children: unknown) => {
  const { Box } = elementsOf(kit)
  return (
    <Box width={width} height={TEXT_LINE} flexShrink={0} alignItems="center">
      {children as never}
    </Box>
  )
}

const liveStill = (kit: Kit, part: Live) => {
  const { pct, own, mark: passed = null } = part.props as { pct?: number; own?: Ink; mark?: number | null }
  if (part.live === 'gauge' && typeof pct === 'number' && own) return onLine(kit, part.width, meter(kit, { pct, mark: passed, ink: own }))
  return segs(kit, part.still, { size: 'footnote' })
}

const detailPiece = (kit: Kit, piece: Seg | Live, isLast: boolean, isName: boolean) => {
  const { Box, Text } = elementsOf(kit)
  if (isLive(piece)) return liveStill(kit, piece)
  const word = piece.text.trim()
  const color = inkOf(piece.color)
  const drawnMark = ICON_MARKS()[word]
  if (drawnMark) return onLine(kit, MARK_CELLS, icon(kit, drawnMark, color, 11))
  if (SQUARE_MARKS().includes(word)) return onLine(kit, MARK_CELLS, picture(kit, checksPicture([{ ink: color, verdict: word === ICON.pending ? 'ask' : 'rule' }]), 3, 14))
  if (word === '·') return onLine(kit, MARK_CELLS, <Text color={inks().quiet} size="footnote">·</Text>)
  const words = (
    <Text color={color} size="footnote" tabular {...(piece.bold ? { weight: 'semibold' } : {})} {...(isName ? { wrap: 'truncate-end' } : {})}>
      {word}
    </Text>
  )
  // The terminal pads a column with spaces: here it is a column.
  const isColumn = isName || (!isLast && / $/.test(piece.text) && widthOf(piece.text) > 4)
  if (isColumn) return <Box width={isName ? NAME_CELLS : widthOf(piece.text)} flexShrink={0}>{words}</Box>
  if (isLast) return <Box flexGrow={1} flexShrink={1} width="0%">{words}</Box>
  return <Box flexShrink={0}>{words}</Box>
}

const detailLine = (kit: Kit, line: Row | string, index: number) => {
  const { Box, Text } = elementsOf(kit)
  const colors = inks()
  if (typeof line === 'string') {
    const listed = /^· (.*)$/s.exec(line)
    return (
      <Box key={`detail-${index}`} alignItems="flex-start">
        {listed ? onLine(kit, MARK_CELLS, <Text color={colors.quiet} size="footnote">·</Text>) : null}
        <Box flexGrow={1} flexShrink={1} width="0%">
          <Text color={colors.label} size="footnote">{listed ? (listed[1] ?? '') : line}</Text>
        </Box>
      </Box>
    )
  }
  const pieces = line.filter(piece => isLive(piece) || piece.text.trim() !== '')
  const [first] = pieces
  const second = pieces[1]
  // A fact: its name is padded to one width, or longer than it. What stands before a bar is a name too.
  const isFact = first !== undefined && !isLive(first) && second !== undefined && (isLive(second) || (pieces.length === 2 && first.color === QUIET && widthOf(first.text) >= NAME_CELLS))
  return (
    <Box key={`detail-${index}`} alignItems="flex-start" columnGap="xs">
      {pieces.map((piece, at) => detailPiece(kit, piece, at === pieces.length - 1, isFact && at === 0)) as never}
    </Box>
  )
}

/** The details of the one open row among `items`, to stand under the line they are in. */
export const details = (kit: Kit, items: Pick<Item, 'key' | 'block' | 'more'>[]) => {
  const { Box } = elementsOf(kit)
  const open = items.find(item => isOpen(kit, item))
  if (!open?.more) return []
  return [
    <Box
      key={once(kit, `more-${idOf(open)}`)}
      flexDirection="column"
      borderStyle="round"
      borderColor={CLEAR}
      backgroundColor={well()}
      padding={0}
      paddingX={EDGE}
      paddingY="xs"
      rowGap={0.2}
      marginTop={0.2}
      marginBottom={0.4}
    >
      {open.more().map((line, index) => detailLine(kit, line, index)) as never}
    </Box>,
  ]
}

// ---------------------------------------------------------------- cards

type CardLook = { hasLight?: boolean; edge?: Ink; ground?: Ink; air?: 'xs' | 'sm' | 'md' }

export const card = (kit: Kit, key: string, children: unknown, { hasLight = false, edge = COLORS.rail, ground = COLORS.card, air = 'md' }: CardLook = {}) => {
  const { Box, Svg } = elementsOf(kit)
  const body = (
    <Box flexDirection="column" paddingX="xs" paddingY={air}>
      {hasLight ? <Box position="absolute" width={0} height={0} /> : null}
      {children as never}
    </Box>
  )
  return (
    <Box key={`card-${key}`} flexDirection="column" borderStyle="round" borderColor={hasLight ? CLEAR : edge} backgroundColor={ground} padding={0}>
      {hasLight ? (
        // Laid over the whole card, so it stands first and the body is positioned above it (the empty Box in it): its rows take the clicks.
        <Box position="absolute" top={0} left={0} width="100%" height="100%" alignItems="stretch">
          <Svg source={lightPicture()} alt="" width={FILLING} />
        </Box>
      ) : null}
      {body}
    </Box>
  )
}

/** The title of a card and, at its right, as many notes as it has room for: what runs stands apart, the rest is one line. */
export const heading = (kit: Kit, title: string, notes: Row[] = []) => {
  const { Box } = elementsOf(kit)
  const colors = inks()
  let room = kit.px - pxOf(title, 'footnote') - 16
  const shown = notes.filter(note => {
    const px = pxOf(rowText(note), 'caption') + 14
    // The first that does not fit ends the list: those after it say less.
    room = px <= room ? room - px : -1
    return room >= 0
  })
  return inset(
    kit,
    <Box flexGrow={1} alignItems="center" gap="xs">
      {text(kit, title, { color: colors.label, size: 'footnote', weight: 'semibold', isWhole: true })}
      <Box flexGrow={1} />
      {shown.map((note, index) => (
        <Box key={`note-${index}`} flexShrink={0} {...(index > 0 && isLoud(shown[index - 1]) ? { marginLeft: 'xs' } : {})}>
          {segs(kit, index > 0 && !isLoud(shown[index - 1]) ? [{ text: '· ', color: colors.quiet }, ...note] : note, { size: 'caption', isWhole: true })}
        </Box>
      ))}
    </Box>,
    { paddingBottom: 0.5 },
  )
}

const isLoud = (note: Row | undefined) => note !== undefined && note.some(piece => !isLive(piece) && piece.color !== QUIET)

export const hairline = (kit: Kit) => {
  const { Box } = elementsOf(kit)
  return inset(kit, <Box height={0.05} flexGrow={1} backgroundColor={COLORS.rail} />, { paddingTop: 1, paddingBottom: 0.8 })
}

/** A word that starts a line of its own. */
export const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** The paths in `words` shortened until all fits `room` pixels. */
export const shortPaths = (words: string, room: number, size: Size) => fittingPaths(words, text => pxOf(text, size) <= room)
