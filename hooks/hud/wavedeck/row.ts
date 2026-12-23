import type { Face } from './face'
import { TEXT, LABEL, QUIET, COLORS } from './look'

export type Ink = string

export type Seg = { text: string; color: Ink; bold?: boolean; back?: Ink }

/** A part that moves by itself on the terminal's clock; `still` is the same part where nothing may move. */
export type Live = {
  live: 'gauge' | 'lane' | 'clock' | 'sign' | 'surge' | 'wave' | 'bars'
  key: string
  width: number
  props: Record<string, unknown>
  still: Seg[]
}

export type Row = (Seg | Live)[]

/** A row and what a press unfolds under it. `more` is null where the row already says everything; then it is no button.
 * `face` is what the row says, for a surface that draws it and does not write it in cells. */
export type Item = { key: string; row: Row; more: (() => (Row | string)[]) | null; block?: Block; face?: Face }

type Block = { id: string; isFirst: boolean; isLast: boolean }

export type Columns = { left: Item[]; right: Item[] }

export const NAME_WIDTH = 9

export const LEAD_WIDTH = 2 + NAME_WIDTH

/** `→ Sat 16:40`, `≈51 min left`. */
export const DETAILS_WIDTH = 12
/** `≈16 h left → Sat 17:40`, `→ Sat 16:40, in 25 h`. */
export const WHOLE_WIDTH = 22

const FACT_NAME_WIDTH = 14

const MAX_WRAP_LINES = 8

export const RED_FROM = 90

const BYTES_PER_GB = 1024 ** 3

/** Control bytes of text that came from tools and agents would move the cursor or restyle the pane. */
const clean = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ' ')

export const seg = (text: string, color: Ink = TEXT, bold = false): Seg =>
  bold ? { text: clean(text), color, bold } : { text: clean(text), color }

export const isLive = (piece: Seg | Live): piece is Live => 'live' in piece

/**
 * East Asian wide and fullwidth characters (Unicode UAX #11) and emoji shown as pictures (Emoji_Presentation) take two
 * cells of a terminal: CJK, Hangul, fullwidth forms, 〈 〉, 🚀. The pane's own signs (● ✓ × ◆ ▪) are none of them.
 */
const WIDE: [number, number][] = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec], [0x23f0, 0x23f0], [0x23f3, 0x23f3],
  [0x25fd, 0x25fe], [0x2614, 0x2615], [0x2648, 0x2653], [0x267f, 0x267f], [0x2693, 0x2693], [0x26a1, 0x26a1],
  [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5], [0x26ce, 0x26ce], [0x26d4, 0x26d4], [0x26ea, 0x26ea],
  [0x26f2, 0x26f3], [0x26f5, 0x26f5], [0x26fa, 0x26fa], [0x26fd, 0x26fd], [0x2705, 0x2705], [0x270a, 0x270b],
  [0x2728, 0x2728], [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797],
  [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50], [0x2b55, 0x2b55],
  [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf], [0xa960, 0xa97f],
  [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe6f], [0xff00, 0xff60], [0xffe0, 0xffe6],
  [0x16fe0, 0x16fe4], [0x17000, 0x18cff], [0x1b000, 0x1b2ff], [0x1f004, 0x1f004], [0x1f0cf, 0x1f0cf],
  [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f202], [0x1f210, 0x1f23b], [0x1f240, 0x1f248],
  [0x1f250, 0x1f251], [0x1f260, 0x1f265], [0x1f300, 0x1f64f], [0x1f680, 0x1f6c5], [0x1f6cc, 0x1f6cc],
  [0x1f6d0, 0x1f6d2], [0x1f6d5, 0x1f6d7], [0x1f6dc, 0x1f6df], [0x1f6eb, 0x1f6ec], [0x1f6f4, 0x1f6fc],
  [0x1f7e0, 0x1f7eb], [0x1f7f0, 0x1f7f0], [0x1f90c, 0x1f93a], [0x1f93c, 0x1f945], [0x1f947, 0x1f9ff],
  [0x1fa70, 0x1faff], [0x20000, 0x3fffd],
]
/** Combining marks, joiners, variation selectors and the vowels and finals of old Hangul take no cell of their own. */
const ZERO: [number, number][] = [
  [0x0300, 0x036f], [0x0483, 0x0489], [0x1160, 0x11ff], [0x200b, 0x200f], [0x20d0, 0x20ff], [0xd7b0, 0xd7ff],
  [0xfe00, 0xfe0f], [0xfe20, 0xfe2f], [0x1f3fb, 0x1f3ff], [0xe0000, 0xe0fff],
]
const within = (ranges: [number, number][], code: number) => ranges.some(([from, to]) => code >= from && code <= to)

/** Each code point is looked up in the tables once: the pane draws the same few signs over and over. */
const known = new Map<number, number>()

/** The cells one code point takes on a terminal: 0, 1 or 2. */
export const cellWidth = (char: string) => {
  const code = char.codePointAt(0) ?? 0
  // Below the first combining mark every character takes one cell: most text is decided here.
  if (code < 0x0300) return 1
  let cells = known.get(code)
  if (cells === undefined) {
    cells = within(ZERO, code) ? 0 : within(WIDE, code) ? 2 : 1
    known.set(code, cells)
  }
  return cells
}

/** Text that has nothing from U+0300 on, the most of it, is one cell a character, and each character its own cluster. */
const NARROW_ONLY = /^[\u0000-\u02ff]*$/
const PICTURE = /\p{Extended_Pictographic}/u
const JOINS = /[\u0300-\u036f\u0483-\u0489\u1160-\u11ff\u200b-\u200f\u20d0-\u20ff\ud7b0-\ud7ff\ufe00-\ufe0f\ufe20-\ufe2f\ud800-\udfff]/
const isFlagLetter = (code: number) => code >= 0x1f1e6 && code <= 0x1f1ff

const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/** What a reader sees as one character (👩‍💻, 👍🏽, ❤️, 🇺🇦, é), one at a time: never split, measured whole. */
export function* eachCluster(text: string): Generator<string> {
  // Without a mark, joiner, selector, jamo or anything past U+FFFF, each character is its own cluster: the pane's signs.
  if (NARROW_ONLY.test(text) || !JOINS.test(text) || !graphemes) yield* text
  else for (const part of graphemes.segment(text)) yield part.segment
}

export const clustersOf = (text: string): string[] => (NARROW_ONLY.test(text) || !JOINS.test(text) ? [...text] : [...eachCluster(text)])

/**
 * The cells one cluster takes: its first character's, but two for an emoji drawn as a picture, as a terminal draws it:
 * one asked for with U+FE0F (❤️), joined with U+200D (👩‍💻), with a skin tone (👍🏽), or a flag of two letters (🇺🇦).
 */
export const clusterWidth = (cluster: string) => {
  const first = cluster.codePointAt(0) ?? 0
  const base = cellWidth(String.fromCodePoint(first))
  if (base === 2 || cluster.length === 1) return base
  if (isFlagLetter(first) && isFlagLetter(cluster.codePointAt(2) ?? 0)) return 2
  const isPicture = PICTURE.test(cluster)
  if (isPicture && /[\u200d\ufe0f]|\u{1f3fb}|\u{1f3fc}|\u{1f3fd}|\u{1f3fe}|\u{1f3ff}/u.test(cluster)) return 2
  return base
}

/** The cells a text takes on a terminal, not its characters: 宽 takes two, and so does 👩‍💻. Past `limit` it stops counting. */
export const widthOf = (text: string, limit = Infinity) => {
  if (NARROW_ONLY.test(text)) return text.length
  let total = 0
  if (!JOINS.test(text)) {
    // Each character its own cluster, as in the pane's own signs: counted without segmenting.
    for (let i = 0; i < text.length && total <= limit; i += 1) total += cellWidth(text[i]!)
    return total
  }
  for (const cluster of eachCluster(text)) {
    total += clusterWidth(cluster)
    if (total > limit) break
  }
  return total
}

/** `text` with spaces after it to fill `width` cells, as padEnd does for characters. */
export const padTo = (text: string, width: number) => text + ' '.repeat(Math.max(0, width - widthOf(text)))

/** `text` with spaces before it to fill `width` cells, as padStart does for characters. */
export const padLeft = (text: string, width: number) => ' '.repeat(Math.max(0, width - widthOf(text))) + text

/** As many whole clusters of `text` as fit in `width` cells. */
export const fitCells = (text: string, width: number) => {
  if (NARROW_ONLY.test(text)) return text.slice(0, Math.max(0, width))
  let used = 0
  let out = ''
  for (const cluster of clustersOf(text)) {
    const cells = clusterWidth(cluster)
    if (used + cells > width) break
    used += cells
    out += cluster
  }
  return out
}

export const lengthOf = (row: Row) => row.reduce((total, piece) => total + (isLive(piece) ? piece.width : widthOf(piece.text)), 0)

/** `text` in `width` cells, its end cut with … where it does not fit; a wide character is never split. */
export const cut = (text: string, width: number) =>
  width <= 0 ? '' : widthOf(text) <= width ? text : `${fitCells(text, width - 1)}…`

/** A path of three parts or more, or one that ends in a file. */
const PATHS = /\S*[\\/]\S*[\\/]\S+|\S+[\\/][^\\/\s]+\.\w+/g

/** The paths in `words` shortened from the left until all fits, at last to the file alone: it says the most. */
export const fittingPaths = (words: string, fits: (text: string) => boolean) => {
  let out = words
  for (const path of words.match(PATHS) ?? []) {
    const parts = path.split(/[\\/]/)
    const separator = path.includes('\\') ? '\\' : '/'
    let short = path
    while (!fits(out) && parts.length > 1) {
      parts.shift()
      const next = parts.length > 1 ? `…${separator}${parts.join(separator)}` : parts[0]!
      out = out.replace(short, () => next)
      short = next
    }
  }
  return out
}

export const flat = (text: string) => clean(text).replace(/\s+/g, ' ').trim()

const channelsOf = (hex: string) => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))

export const mix = (from: Ink, to: Ink, amount: number) => {
  const target = channelsOf(to)
  const channels = channelsOf(from).map((value, i) => Math.round(value + ((target[i] ?? value) - value) * amount))
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

/** Few steps, so that a line of them stays a few pieces of text. */
const GLOW_STEPS = 6

/** The colour at `part` (0 to 1) of a line that goes from one to another. */
export const glow = (from: Ink, to: Ink, part: number): Ink =>
  mix(from, to, Math.round(Math.min(1, Math.max(0, part)) * GLOW_STEPS) / GLOW_STEPS)

/** One rule for bars, badges and disks: red from `bad` percent used, yellow from `warn`, else the owner's colour. */
export const shade = (percent: number, own: Ink, warn = 75, bad = RED_FROM): Ink =>
  percent >= bad ? COLORS.bad : percent >= warn ? COLORS.warn : own

export const merged = (cells: Seg[]): Seg[] =>
  cells.reduce<Seg[]>((out, cell) => {
    const last = out[out.length - 1]
    if (last && last.color === cell.color) last.text += cell.text
    else out.push({ ...cell })
    return out
  }, [])

const gigabytes = (value: number) => (value < 9.95 ? value.toFixed(1) : value.toFixed(0))

/** A whole number of GB is written without its zero: 8, not 8.0. */
export const size = (bytes: number) => gigabytes(bytes / BYTES_PER_GB).replace(/\.0$/, '')

export const tokens = (amount: number) =>
  amount >= 1e6 ? `${(amount / 1e6).toFixed(1).replace('.0', '')}M` : `${Math.round(amount / 1000)}k`

/** Tokens to the last one where there are few. */
export const amountOf = (count: number) => (count < 1000 ? String(count) : tokens(count))

export const usd = (amount: number) => `$${amount.toFixed(2)}`

const two = (value: number) => String(value).padStart(2, '0')

export const took = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 3600) return `${Math.floor(seconds / 60)}:${two(seconds % 60)}`
  return `${Math.floor(seconds / 3600)}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`
}

export const hhmm = (at: number) => `${two(new Date(at).getHours())}:${two(new Date(at).getMinutes())}`

export const isSameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

export const count = (amount: number, noun: string) => `${amount} ${noun}${amount === 1 ? '' : 's'}`

export const lead = (icon: string, name: string, color: Ink = QUIET): Seg[] => [seg(`${icon} `, color), seg(padTo(name, NAME_WIDTH), LABEL)]

export const fact = (name: string, value: string, color: Ink = TEXT): Row => [seg(padTo(name, FACT_NAME_WIDTH), QUIET), seg(value, color)]

/** The row `cells` shorter where its name (the piece at `name`) becomes a button with chrome: first the spaces after the
 * name, then the spaces at the row's end, then its end is cut; only where it ends in a moving part, which keeps its width
 * (an agent's clock), the name itself is cut, never to nothing. */
export const shortenRow = (row: Row, cells: number, name: number, isNameKept = false): Row => {
  let left = cells
  const out = [...row]
  const trim = (index: number) => {
    const piece = out[index]
    if (!piece || isLive(piece) || left <= 0) return false
    const kept = piece.text.replace(/ +$/, match => match.slice(Math.min(left, match.length)))
    left -= widthOf(piece.text) - widthOf(kept)
    out[index] = { ...piece, text: kept }
    return kept.length === 0
  }
  if (!isNameKept) trim(name)
  for (let index = out.length - 1; index > name && trim(index); index -= 1);
  const last = out[out.length - 1]
  if (left > 0 && last && !isLive(last) && out.length - 1 > name) return fitRow(out, Math.max(0, lengthOf(out) - left))
  const named = out[name]
  if (left > 0 && named && !isLive(named)) out[name] = { ...named, text: cut(named.text, Math.max(1, widthOf(named.text) - left)) }
  return out
}

/** Cut where the row passes `width`: the piece that crosses it ends in `…` and what follows is left out, so a row is never
 * wider than its place, also where no moving part clips it (VS Code). A live last piece draws at its own width and is kept. */
export const fitRow = (row: Row, width: number): Row => {
  const last = row[row.length - 1]
  if (!last || isLive(last) || lengthOf(row) <= width) return row
  const out: Row = []
  let used = 0
  for (const piece of row) {
    const size = lengthOf([piece])
    if (used + size <= width) {
      out.push(piece)
      used += size
      continue
    }
    if (!isLive(piece) && width - used > 0) out.push({ ...piece, text: cut(piece.text, width - used) })
    break
  }
  return out
}

const plainOf = (row: Row) => row.map(piece => (isLive(piece) ? piece.still.map(cell => cell.text).join('') : piece.text)).join('')

const wordsOf = (text: string) =>
  flat(text)
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

/** What a line says; the name of a fact (a quiet cell of 14) is no news. */
const sayingOf = (line: Row | string) => {
  if (typeof line === 'string') return line
  const [first] = line
  const isFactName = first && !isLive(first) && first.color === QUIET && widthOf(first.text) === FACT_NAME_WIDTH
  return plainOf(isFactName ? line.slice(1) : line)
}

export const adds = (row: Row, width: number, lines: (Row | string)[]): boolean => {
  const seen = new Set(wordsOf(plainOf(fitRow(row, width))))
  return lines.some(line => wordsOf(sayingOf(line)).some(word => !seen.has(word)))
}

export const moreOf = (row: Row, width: number, lines: (Row | string)[]): Item['more'] =>
  adds(row, width, lines) ? () => tidy(lines) : null

/**
 * `text` in lines of `width` cells, at most MAX_WRAP_LINES, the last ending in … when there is more. A word wider than a
 * line, as a sentence in Chinese is, breaks between its characters. One pass, that stops once the lines are full.
 */
export const wrap = (text: string, width: number): string[] => {
  if (width <= 0) return ['']
  const lines: string[] = []
  let line: string | null = null
  let used = 0
  let isOver = false
  const end = () => {
    if (line !== null) lines.push(line)
    line = null
    used = 0
    return lines.length >= MAX_WRAP_LINES
  }
  words: for (const word of flat(text).split(' ')) {
    const cells = widthOf(word, width)
    if (line !== null && used + 1 + cells <= width) {
      line += ` ${word}`
      used += 1 + cells
      continue
    }
    if (end()) {
      isOver = true
      break
    }
    if (cells <= width) {
      line = word
      used = cells
      continue
    }
    for (const cluster of eachCluster(word)) {
      const size = clusterWidth(cluster)
      if (line !== null && used + size > width && end()) {
        isOver = true
        break words
      }
      line = (line ?? '') + cluster
      used += size
    }
  }
  if (!isOver) {
    end()
    return lines
  }
  return [...lines.slice(0, MAX_WRAP_LINES - 1), cut(`${lines[MAX_WRAP_LINES - 1]} …`, width)]
}

export const dotted = (parts: Row[], room: number): Row => {
  let joined: Row = []
  for (const part of parts) {
    const longer = joined.length > 0 ? [...joined, seg(' · ', QUIET), ...part] : part
    if (lengthOf(longer) > room) break
    joined = longer
  }
  return joined
}

export const present = (items: (Item | null)[]) => items.filter((item): item is Item => item !== null)

const tidy = <T extends Row | string>(lines: T[]): T[] => lines.map(line => (typeof line === 'string' ? (clean(line) as T) : line))

export const rowsOrNull = <T extends Row | string>(lines: T[]): (() => T[]) | null => (lines.length > 0 ? () => tidy(lines) : null)
