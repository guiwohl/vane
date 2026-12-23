import type { Line } from './deck'
import type { LogFace } from './face'
import { TEXT, LABEL, QUIET, CLAUDE, GOOD, ICON, COLORS } from './look'
import { sign } from './live'
import { LEAD_WIDTH, adds, cut, fact, fittingPaths, flat, hhmm, padTo, rowsOrNull, seg, widthOf } from './row'
import type { Ink, Item, Row } from './row'
import { tr } from './text'

const WIDE_LOG_WIDTH = 80

/** Who wrote a line, in the pane's language: the ids stay as they are stored, an agent's name as it came. */
const whoName = (who: string) => tr().log.who[who] ?? who

const whoWidth = (names: string[], width: number) =>
  Math.min(width >= WIDE_LOG_WIDTH ? 22 : 14, 2 + Math.max(4, ...names.map(name => widthOf(whoName(name)))))

const signOf = (line: Line): [string, Ink] => {
  if (line.kind === 'error') return [ICON.failed, COLORS.bad]
  if (line.kind === 'done') return [ICON.done, GOOD]
  return line.who === 'you' ? [ICON.you, TEXT] : [ICON.step, QUIET]
}

const stateOf = ({ kind, who }: Line): LogFace['state'] => {
  if (kind !== 'info') return kind
  return who === 'you' ? 'you' : 'step'
}

const whoColor = (who: string): Ink => {
  if (who === 'main') return CLAUDE
  return who === 'you' ? TEXT : LABEL
}

/** `isRepeat`: the row above has the same minute and the same writer, so this one leaves them blank: the eye reads the change. */
export const logItem = (line: Line, width: number, wanted = whoWidth([line.who], width), times = 1, isRepeat = false): Item => {
  // In a narrow pane the name leaves, so that the text keeps room.
  const room = width - LEAD_WIDTH - 6
  const who = room < 5 ? 0 : Math.min(wanted, room)
  const roomForText = width - LEAD_WIDTH - who - (times > 1 ? `×${times} `.length : 0)
  const key = `log-${line.at}-${line.who}-${line.text.length}`
  const [icon, color] = signOf(line)
  const row: Row = [
    sign(key, icon, color, 'flash'),
    seg(isRepeat ? ' '.repeat(LEAD_WIDTH - 1) : ` ${hhmm(line.at)}`.padEnd(LEAD_WIDTH - 1), QUIET),
    ...(who > 0 ? [seg(isRepeat ? ' '.repeat(who) : padTo(cut(whoName(line.who), who - 2), who), whoColor(line.who))] : []),
    ...(times > 1 ? [seg(`×${times} `, QUIET)] : []),
    seg(fittingPaths(flat(line.text), text => widthOf(text) <= roomForText), line.kind === 'error' ? COLORS.bad : QUIET),
  ]
  // The name and the text are there where the row shows them whole.
  // A repeat names its writer in the row above: its details are only its text, where the row cuts it.
  const from = isRepeat ? [] : [fact(tr().log.from, whoName(line.who))]
  const face: LogFace = {
    kind: 'log',
    at: line.at,
    who: flat(whoName(line.who)),
    whoInk: whoColor(line.who),
    text: flat(line.text),
    state: stateOf(line),
    times,
    isRepeat,
  }
  return { key, row, more: rowsOrNull([...from, line.text].filter(detail => adds(row, width, [detail]))), face }
}

/** A log row, and for a repeat the same row with its time and writer: what it shows when it is the first row in sight. */
export type LogItem = Item & { whole?: Item }

/** The newest `count` rows of the log: the first of them names its time and writer, as the row above it is out of sight. */
export const lastLogRows = (entries: LogItem[], count: number): Item[] =>
  entries.slice(-count).map((item, index) => (index === 0 && item.whole ? item.whole : item))

/** `Edit a.ts` and `Edit b.ts` as `Edit a.ts, b.ts`; another verb starts after a dot. */
const joinedText = (texts: string[]) => {
  const verbOf = (text: string) => /^([A-Z]\w+) \S/.exec(text)?.[1] ?? null
  return texts.reduce((out, text, index) => {
    if (index === 0) return text
    const verb = verbOf(text)
    const isSame = verb !== null && verb !== 'Bash' && verb === verbOf(texts[index - 1] ?? '')
    return isSame ? `${out}, ${text.slice(verb.length + 1)}` : `${out} · ${text}`
  }, '')
}

type Group = { line: Line; times: number; texts: string[] }

const isRepeatOf = (above: Line, line: Line) => above.who === line.who && hhmm(above.at) === hhmm(line.at)

const isStep = (line: Line) => line.kind === 'info' && line.who !== 'you'

/** The small steps one writer made in one minute share a row as long as they fit it whole. */
const inMinutes = (groups: Group[], isFitting: (text: string) => boolean) =>
  groups.reduce<Group[]>((out, group) => {
    const last = out[out.length - 1]
    const text = group.times > 1 ? `${flat(group.line.text)} ×${group.times}` : flat(group.line.text)
    const texts = [...(last?.texts ?? []), text]
    const isNext = last !== undefined && isStep(last.line) && isStep(group.line) && isRepeatOf(last.line, group.line)
    if (isNext && isFitting(joinedText(texts))) out[out.length - 1] = { line: { ...group.line, text: joinedText(texts) }, times: 1, texts }
    else out.push({ ...group, texts: [text] })
    return out
  }, [])

export const logItems = (lines: Line[], width: number, isFitting?: (text: string) => boolean): LogItem[] => {
  const same = lines.reduce<{ line: Line; times: number }[]>((out, line) => {
    const last = out[out.length - 1]
    if (last && last.line.who === line.who && last.line.text === line.text && last.line.kind === line.kind) {
      last.line = line
      last.times += 1
    } else out.push({ line, times: 1 })
    return out
  }, [])
  const who = whoWidth(
    same.map(group => group.line.who),
    width,
  )
  const groups = inMinutes(same.map(group => ({ ...group, texts: [] })), isFitting ?? (text => widthOf(text) <= width - LEAD_WIDTH - who))
  return groups.map((group, index) => {
    const above = groups[index - 1]?.line
    const isRepeat = above !== undefined && isRepeatOf(above, group.line)
    const item = logItem(group.line, width, who, group.times, isRepeat)
    return isRepeat ? { ...item, whole: logItem(group.line, width, who, group.times) } : item
  })
}
