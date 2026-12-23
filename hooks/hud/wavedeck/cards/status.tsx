import { TITLE } from '../frame'
import { COLORS, QUIET } from '../look'
import { isLive, mix, took } from '../row'
import type { Ink, Item, Row } from '../row'
import { statusOf } from '../session'
import { tr } from '../text'
import type { AlertFace } from '../face'
import { capital, card, CHROME, CLEAR, clock, clockWidth, details, dot, grow, icon, inks, MID_GREY, pxOf, row, rowText, text } from './kit'
import type { Kit } from './kit'

const elementsOf = (kit: Kit) => kit.drawing.elements as any

// ---------------------------------------------------------------- the state, outside the cards

/** The state of the main thread. Its ground is a colour of its own, whole: a thin tint would leave the words to the app's theme. */
const pill = (kit: Kit) => {
  const { Box } = elementsOf(kit)
  const { deck, now } = kit.drawing
  const { state, word, since } = statusOf(deck, now)
  const isWaiting = state === 'waiting'
  const ground = { waiting: COLORS.warn, working: mix(COLORS.card, COLORS.good, 0.16), idle: COLORS.card }[state]
  const color: Ink = { waiting: COLORS.ink, working: mix(COLORS.good, COLORS.text, 0.2), idle: COLORS.label }[state]
  const ticks = since === null ? null : clock(kit, 'state', since, clockWidth(since, now), { color, size: 'footnote', isStrong: true })
  return (
    <Box
      key="state"
      borderStyle="round"
      borderColor={CLEAR}
      backgroundColor={ground}
      padding={0}
      paddingLeft="sm"
      paddingRight={ticks ? 'xs' : 'sm'}
      gap="xs"
      alignItems="center"
      flexShrink={0}
    >
      {state === 'working' ? (dot(kit, COLORS.good) as never) : null}
      {text(kit, since !== null && !ticks ? `${capital(word)} ${took(now - since)}` : capital(word), { color, size: 'footnote', weight: isWaiting ? 'semibold' : 'medium', isWhole: true }) as never}
      {ticks as never}
    </Box>
  )
}

const isRed = (note: Row) => note.some(piece => !isLive(piece) && piece.color === COLORS.bad)
const isSaid = (note: Row) => note.some(piece => !isLive(piece) && piece.color !== QUIET)

/** What stands beside the state, what needs a look first; no more than the room holds. */
const notesOf = (kit: Kit, room: number): Row[] => {
  const { deck } = kit.drawing
  const { state, notes } = statusOf(deck, kit.drawing.now)
  const last = deck.receipt ? tr().session.lastTurnTook(took(deck.receipt.durationMs)) : ''
  const rank = (note: Row) => (isRed(note) ? 0 : isSaid(note) ? 1 : rowText(note) === last ? 2 : 3)
  // While it works, the edits are no news: the log has them.
  const wanted = notes.filter(note => state === 'idle' || rank(note) < 2).sort((a, b) => rank(a) - rank(b))
  let left = room
  return wanted.filter(note => {
    left -= pxOf(rowText(note), 'footnote') + 16
    return left >= 0
  })
}

export const statusNotes = (kit: Kit, room: number, isOnCard = false) =>
  notesOf(kit, room).map((note, index, notes) => {
    const follows = index > 0 && !isSaid(note) && !isSaid(notes[index - 1] ?? [])
    const { Box } = elementsOf(kit)
    const colors = inks()
    // Outside a card the words take the app's own inks, right on its light and dark grounds alike.
    const look = isOnCard
      ? { color: isRed(note) ? colors.bad : isSaid(note) ? colors.text : colors.quiet }
      : isRed(note) ? { color: 'error' } : isSaid(note) ? {} : { dimColor: true }
    return (
      <Box key={`note-${index}`} flexShrink={0} {...(follows ? { marginLeft: -0.3 } : {})}>
        {text(kit, `${follows ? '· ' : ''}${rowText(note)}`, { ...look, size: 'footnote', isWhole: true }) as never}
      </Box>
    )
  })

export const header = (kit: Kit) => {
  const { Box } = elementsOf(kit)
  const { state, word, since } = statusOf(kit.drawing.deck, kit.drawing.now)
  const pillPx = pxOf(`${word}${since === null ? '' : ' 00:00'}`, 'footnote') + (state === 'working' ? 46 : 28)
  const room = kit.px + 24 - pillPx - pxOf(TITLE) - 40
  return (
    <Box key="header" alignItems="center" gap="sm" paddingLeft="xs">
      {icon(kit, 'wavedeck', mix(COLORS.claude, MID_GREY, 0.25), 14) as never}
      {room > -40 ? (text(kit, TITLE, { weight: 'semibold', isWhole: true }) as never) : null}
      <Box flexGrow={1} />
      {statusNotes(kit, room) as never}
      {pill(kit) as never}
    </Box>
  )
}

/** The state for a card that has no header. */
export const statusPill = pill

// ---------------------------------------------------------------- what needs the person

export type AlertItem = Item & { face: AlertFace }

/** `isSmall`: in a card of few lines its line is as high as the others. */
export const alertRow = (kit: Kit, item: AlertItem, isSmall = false) => {
  const { Box } = elementsOf(kit)
  const { face } = item
  const colors = inks()
  const hasTail = face.tail !== '' && pxOf(face.head) + 90 < kit.px
  return row(kit, item, { label: face.tail ? `${face.head}: ${face.tail}` : face.head, air: isSmall ? 0.2 : 0.3 }, named => (
    <Box gap="sm" alignItems="center" flexGrow={1} minWidth={0}>
      {icon(kit, 'alert', face.isWarning ? COLORS.warn : COLORS.bad, isSmall ? 13 : 14) as never}
      <Box flexShrink={hasTail ? 0 : 1} minWidth={0}>
        {named(text(kit, face.head, { color: colors.text, weight: 'semibold', size: isSmall ? 'footnote' : 'body' })) as never}
      </Box>
      {(hasTail ? grow(kit, text(kit, face.tail, { color: colors.label, size: 'footnote' })) : <Box flexGrow={1} />) as never}
    </Box>
  ))
}

export const alertsCard = (kit: Kit, items: AlertItem[]) => {
  if (items.length === 0) return null
  const ink = items.every(item => item.face.isWarning) ? COLORS.warn : COLORS.bad
  return card(
    kit,
    'alerts',
    items.flatMap(item => [alertRow(kit, item), ...details(kit, [item])]),
    { edge: mix(COLORS.card, ink, 0.4), ground: mix(COLORS.card, ink, 0.08), air: 'xs' },
  )
}
