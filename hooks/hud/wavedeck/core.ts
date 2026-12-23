// Pure data: nothing here touches `$`, so tests call these directly.
import type {
  AgentCard,
  Bucket,
  Check,
  ContextPart,
  Gate,
  Input,
  LimitPoint,
  LogLine,
  Loop,
  Main,
  PastTurn,
  Receipt,
  Spent,
  Tally,
  ToolNote,
  Turn,
  Usage,
} from './types'
import { tr } from './text'

export const NO_INPUT: Input = { read: 0, written: 0, fresh: 0 }
export const DEFAULT_MAIN: Main = {
  model: '',
  effort: '',
  steps: 0,
  isRunning: false,
  speed: null,
  waiting: null,
  input: NO_INPUT,
  spent: [],
  since: null,
}
export const DEFAULT_USAGE: Usage = {
  pct: null,
  tokens: null,
  window: 0,
  compactWindow: null,
  compactAt: null,
  compactFor: 0,
  compactMisses: 0,
  costUsd: null,
  limits: [],
  compactions: 0,
  lastCompactAt: null,
  isCompactEstimate: false,
  isCompactHooked: false,
  hasFill: false,
  limitsAt: null,
  limitTrail: {},
  parts: [],
  cache: { warmUntil: null, ttl: '', missedFor: [] },
}
const NO_TALLY: Tally = { rule: 0, ask: 0, cleared: 0, deny: 0 }
export const DEFAULT_GATE: Gate = { recent: [], totals: { file: NO_TALLY, shell: NO_TALLY, other: NO_TALLY } }
export const DEFAULT_TURN: Turn = {
  edits: 0,
  errorStreak: 0,
  errors: 0,
  startedAt: 0,
  costAtStart: null,
  input: NO_INPUT,
}
const NO_RECEIPT: Receipt = { durationMs: 0, agents: 0, edits: 0, errors: 0, costDelta: null, reason: '', input: NO_INPUT }
const NEW_CARD: AgentCard = {
  id: '',
  type: 'agent',
  model: '',
  description: '',
  status: 'running',
  spawnedAt: 0,
  endedAt: null,
  ctx: 0,
  out: 0,
  sent: 0,
  steps: 0,
  lastStop: null,
  tools: [],
  answer: '',
}

const MAX_RECENT_CHECKS = 80
const MAX_CARDS = 24
const MAX_LOOPS = 60
const MAX_TOOL_NOTES = 3
const MIN_COST_SHOWN = 0.005
export const COMPACT_TRIES = 3

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Stored state may be half written or from before a field existed: it is read over its defaults. */
export const normalize = <T extends object>(defaults: T, stored: unknown): T =>
  isObject(stored) ? ({ ...defaults, ...stored } as T) : defaults

export const listOf = <T>(stored: unknown): T[] => (Array.isArray(stored) ? (stored as T[]) : [])

export const normalizeUsage = (stored: unknown): Usage => {
  const usage = normalize(DEFAULT_USAGE, stored)
  const trail = isObject(usage.limitTrail) ? usage.limitTrail : {}
  return {
    ...usage,
    limits: listOf(usage.limits),
    limitTrail: Object.fromEntries(Object.entries(trail).map(([kind, points]) => [kind, listOf<LimitPoint>(points)])),
    parts: listOf<ContextPart>(usage.parts),
    cache: normalize(DEFAULT_USAGE.cache, usage.cache),
  }
}

export const normalizeMain = (stored: unknown): Main => {
  const main = normalize(DEFAULT_MAIN, stored)
  return { ...main, input: normalize(NO_INPUT, main.input), spent: listOf(main.spent), waiting: isObject(main.waiting) ? main.waiting : null }
}

export const normalizeTurn = (stored: unknown): Turn => {
  const turn = normalize(DEFAULT_TURN, stored)
  return { ...turn, input: normalize(NO_INPUT, turn.input) }
}

export const normalizeReceipt = (stored: unknown): Receipt | null => {
  if (!stored) return null
  const receipt = normalize(NO_RECEIPT, stored)
  return { ...receipt, input: normalize(NO_INPUT, receipt.input) }
}

const NO_PAST_TURN: PastTurn = { endedAt: 0, durationMs: 0, edits: 0, errors: 0, costDelta: null, reason: '' }
/** How many ended turns the history keeps. */
export const TURNS_KEPT = 10

export const normalizeTurns = (stored: unknown): PastTurn[] =>
  listOf<unknown>(stored)
    .map(turn => normalize(NO_PAST_TURN, turn))
    .slice(-TURNS_KEPT)

/** The history with a turn that has just ended, as `receiptOf` gave it. */
export const turnsAfter = (turns: PastTurn[], receipt: Receipt, endedAt: number): PastTurn[] => {
  const { durationMs, edits, errors, costDelta, reason } = receipt
  return [...turns, { endedAt, durationMs, edits, errors, costDelta, reason }].slice(-TURNS_KEPT)
}

export const normalizeGate = (stored: unknown): Gate => {
  const gate = normalize(DEFAULT_GATE, stored)
  const totals = normalize(DEFAULT_GATE.totals, gate.totals)
  return {
    recent: listOf<Check>(gate.recent),
    totals: {
      file: normalize(NO_TALLY, totals.file),
      shell: normalize(NO_TALLY, totals.shell),
      other: normalize(NO_TALLY, totals.other),
    },
  }
}

export const normalizeCard = (stored: unknown): AgentCard => normalize(NEW_CARD, stored)

export const normalizeLog = (stored: unknown): LogLine[] =>
  listOf<Record<string, unknown>>(stored).map(line => ({
    at: typeof line.at === 'number' ? line.at : 0,
    who: String(line.who ?? ''),
    text: String(line.text ?? ''),
    agentId: typeof line.agentId === 'string' ? line.agentId : null,
    kind: line.kind === 'error' || line.kind === 'done' ? line.kind : 'info',
  }))

export const stripControl = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[\v\f]/g, ' ')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')

export const shorten = (text: string, max: number) => {
  if (max <= 0) return ''
  const oneLine = stripControl(text).replace(/\s+/g, ' ').trim()
  if (oneLine.length <= max) return oneLine
  return `${oneLine.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export const fmtDuration = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const twoDigits = (n: number) => String(n).padStart(2, '0')
  if (minutes < 60) return `${minutes}m${twoDigits(seconds % 60)}s`
  return `${Math.floor(minutes / 60)}h${twoDigits(minutes % 60)}m`
}

/** No output rate: reported tokens include thinking that may arrive unstreamed, so a rate would read in the thousands. */
export const stepSpeed = (sentAt: number, firstAt: number | null) =>
  firstAt === null ? null : { ttftMs: Math.max(0, firstAt - sentAt) }

type Compaction = {
  rawMaxTokens: number
  isAutoCompactEnabled: boolean
  autoCompactThreshold?: number
  categories?: { id?: string; name: string; tokens: number; kind: string }[]
}

export const compactWindowOf = (breakdown: Compaction | null | undefined, window: number): number | null =>
  breakdown && breakdown.isAutoCompactEnabled && breakdown.rawMaxTokens > 0 && breakdown.rawMaxTokens < window
    ? breakdown.rawMaxTokens
    : null

export const contextFill = (usage: Pick<Usage, 'tokens' | 'window' | 'compactWindow'>): { pct: number | null; window: number } => {
  const { compactWindow } = usage
  const window = compactWindow !== null && compactWindow > 0 && compactWindow < usage.window ? compactWindow : usage.window
  return { window, pct: usage.tokens !== null && window > 0 ? (usage.tokens * 100) / window : null }
}

/** Claims the read of the compaction window for a model window, unless it was read already or missed COMPACT_TRIES times. */
export const claimCompactRead = (usage: Usage, window: number): { usage: Usage; isClaimed: boolean } => {
  const misses = usage.window === window ? usage.compactMisses : 0
  const isClaimed = window > 0 && usage.compactFor !== window && misses < COMPACT_TRIES
  return { usage: { ...usage, compactFor: isClaimed ? window : usage.compactFor, compactMisses: misses }, isClaimed }
}

/** A read for a window that a newer claim (a model switch) replaced is dropped; a missing breakdown is a miss, asked again later. */
export const afterCompactRead = (usage: Usage, window: number, breakdown: Compaction | null | undefined): Usage => {
  if (usage.compactFor !== window) return usage
  if (!breakdown) return { ...usage, compactFor: 0, compactMisses: usage.compactMisses + 1 }
  return {
    ...usage,
    compactWindow: compactWindowOf(breakdown, window),
    compactAt: (breakdown.isAutoCompactEnabled && breakdown.autoCompactThreshold) || null,
    compactMisses: 0,
    parts: partsOf(breakdown),
  }
}

/** Claude Code may settle on another window after the session has started, so each turn asks once more. */
export const askCompactAgain = (usage: Usage): Usage => ({ ...usage, compactFor: 0, compactMisses: 0 })

export const forgetCompactRead = (usage: Usage): Usage => ({ ...askCompactAgain(usage), compactWindow: null, compactAt: null })

/**
 * Claude Code reports no fill until the first response after a new session, a /clear or a compaction, so no
 * fill after a response came back means a compaction (a /clear resets `hasFill` before this). It counts as an
 * estimate, and only until session.compact reaches this mod, whose count is the real one.
 */
export const afterFillRead = (usage: Usage, hasFill: boolean, now: number): { usage: Usage; isCompaction: boolean } => {
  if (hasFill) return { usage: usage.hasFill ? usage : { ...usage, hasFill: true }, isCompaction: false }
  if (!usage.hasFill) return { usage, isCompaction: false }
  if (usage.isCompactHooked) return { usage: { ...usage, hasFill: false }, isCompaction: false }
  return {
    usage: { ...usage, hasFill: false, compactions: usage.compactions + 1, lastCompactAt: now, isCompactEstimate: true },
    isCompaction: true,
  }
}

export const afterResponse = (usage: Usage): Usage => (usage.hasFill ? usage : { ...usage, hasFill: true })

/** An estimate made before the hook was reached is dropped: a rewind to the first prompt reads the same. */
export const afterCompactHooked = (usage: Usage): Usage => {
  if (usage.isCompactHooked) return usage
  const withoutEstimate = usage.isCompactEstimate ? { compactions: 0, lastCompactAt: null, isCompactEstimate: false } : {}
  return { ...usage, isCompactHooked: true, ...withoutEstimate }
}

export const limitOf = (reading: { kind: string; percentUsed: number; resetsAt?: string }) => {
  const resetsAt = reading.resetsAt ? Date.parse(reading.resetsAt) : NaN
  return { kind: reading.kind, pct: reading.percentUsed, resetsAt: Number.isFinite(resetsAt) ? resetsAt : null }
}

// Every pattern runs in time linear in its input: redact sees whole commands, prompts and answers before
// they are cut, inside hooks a tool call waits on. A pattern that can start at many points of one run of
// characters and scan to the run's end each time (`\b` before a class that holds `-` or `.`) is quadratic.
const SECRETS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '•••'],
  [/(authorization\s*[:=]\s*)(bearer\s+|basic\s+)?\S+/gi, '$1$2•••'],
  [/\b(bearer)\s+[A-Za-z0-9._~+/-]{8,}=*/gi, '$1 •••'],
  [/\b(sk|pk|rk|ghp|gho|ghs|ghu|ghr|github_pat|xox[abprs])[-_][A-Za-z0-9_-]{8,}/g, '•••'],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, '•••'],
  [/\bAIza[0-9A-Za-z_-]{35}/g, '•••'],
  // A JWT: three base64url parts, the first a JSON header. Not `\b`: that would start at each `eyJ` after a `-`.
  [/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+/g, '•••'],
  [/\bATATT[A-Za-z0-9_=-]{10,}/g, '•••'],
  // The quote a key may end on is JSON's: {"password":"x"}. An unquoted value runs to whitespace, commas and all.
  [/((?:api[_-]?key|access[_-]?token|token|secret|password|passwd|pwd)["']?\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1•••'],
  [/(--(?:token|password|api-key|secret)[= ])("[^"]*"|'[^']*'|\S+)/gi, '$1•••'],
  [/(\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)=)\S+/g, '$1•••'],
  // The password of a URL's user, any scheme, `/` and all (an AWS secret key has them). It ends before the
  // next `://`, so a try started at one `://` never scans past another. Only a `:` is looked past: a look
  // at every character took Claude Code 2.1.333 twenty times as long.
  [/(:\/\/[^\s/:@]+:)(?!@)[^\s@:]*(?::(?!\/\/)[^\s@:]*)*@/g, '$1•••@'],
]

/** Credentials masked, so that nothing stored or cut for display holds one. */
export const redact = (text: string) => SECRETS.reduce((masked, [pattern, mask]) => masked.replace(pattern, mask), text)

const FILE_TOOLS = new Set(['Read', 'Edit', 'Write', 'NotebookEdit', 'Glob', 'Grep'])
const SHELL_TOOLS = new Set(['Bash', 'PowerShell'])
export const EDIT_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit'])

export const bucketOf = (tool: string): Bucket => {
  if (FILE_TOOLS.has(tool)) return 'file'
  return SHELL_TOOLS.has(tool) ? 'shell' : 'other'
}

/** One line saying what a call was about: its command, path or pattern; redacted. */
export const describeInput = (tool: string, input: unknown) => {
  const fields = isObject(input) ? input : {}
  const path = typeof fields.file_path === 'string' ? fields.file_path.split(/[\\/]/).slice(-2).join('/') : ''
  const otherText = [fields.pattern, fields.url, fields.description].find(value => typeof value === 'string')
  const what = typeof fields.command === 'string' ? fields.command : path || (otherText ?? '')
  return redact(what ? `${tool} → ${what}` : tool)
}

/** Keeps the last `max` checks, but never drops a pending ask: its settle must still find it. */
export const trimRecent = (checks: Check[], max: number): Check[] => {
  let toDrop = checks.length - max
  if (toDrop <= 0) return checks
  const kept: Check[] = []
  for (const check of checks) {
    if (toDrop > 0 && check.verdict !== 'ask') {
      toDrop -= 1
      continue
    }
    kept.push(check)
  }
  return kept.slice(-max * 2)
}

export const recordCheck = (gate: Gate, check: Check): Gate => {
  const tally = gate.totals[check.bucket]
  return {
    recent: trimRecent([...gate.recent, check], MAX_RECENT_CHECKS),
    totals: { ...gate.totals, [check.bucket]: { ...tally, [check.verdict]: tally[check.verdict] + 1 } },
  }
}

/** An `ask` settled by the call that followed it: it ran (cleared) or was refused (deny). */
export const settleCheck = (gate: Gate, id: string, didRun: boolean): Gate => {
  const pending = gate.recent.find(check => check.id === id && check.verdict === 'ask')
  if (!pending) return gate
  const verdict = didRun ? 'cleared' : 'deny'
  const tally = gate.totals[pending.bucket]
  return {
    recent: gate.recent.map(check => (check === pending ? { ...check, verdict } : check)),
    totals: { ...gate.totals, [pending.bucket]: { ...tally, ask: Math.max(0, tally.ask - 1), [verdict]: tally[verdict] + 1 } },
  }
}

export const gateSummary = (gate: Gate) => {
  const sum = (['file', 'shell', 'other'] as const).reduce(
    (all, bucket) => ({
      rule: all.rule + gate.totals[bucket].rule,
      ask: all.ask + gate.totals[bucket].ask,
      cleared: all.cleared + gate.totals[bucket].cleared,
      deny: all.deny + gate.totals[bucket].deny,
    }),
    { ...NO_TALLY },
  )
  return { ...sum, total: sum.rule + sum.ask + sum.cleared + sum.deny }
}

/** Errors count in the main loop only (a subagent's failure is its own); edits count from every loop, so delegated work counts. */
export const afterCall = (turn: Turn, call: { inSubagent: boolean; hasFailed: boolean; isEdit: boolean }): Turn => {
  const errorStreak = call.hasFailed ? turn.errorStreak + 1 : 0
  return {
    ...turn,
    errorStreak: call.inSubagent ? turn.errorStreak : errorStreak,
    errors: turn.errors + (!call.inSubagent && call.hasFailed ? 1 : 0),
    edits: turn.edits + (call.isEdit ? 1 : 0),
  }
}

export const receiptOf = (
  turn: Turn,
  end: { durationMs: number; agentsSince: number; costNow: number | null; reason: string },
): Receipt => {
  const spent = end.costNow !== null && turn.costAtStart !== null ? end.costNow - turn.costAtStart : 0
  return {
    durationMs: end.durationMs,
    agents: end.agentsSince,
    edits: turn.edits,
    errors: turn.errors,
    costDelta: spent >= MIN_COST_SHOWN ? spent : null,
    reason: end.reason,
    input: turn.input,
  }
}

type StepUsage = {
  input_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  output_tokens?: number
} | null

/** One request's input by how the prompt cache served it. */
export const inputOf = (usage: StepUsage): Input => ({
  read: usage?.cache_read_input_tokens ?? 0,
  written: usage?.cache_creation_input_tokens ?? 0,
  fresh: usage?.input_tokens ?? 0,
})

export const addInput = (total: Input, more: Input): Input => ({
  read: total.read + more.read,
  written: total.written + more.written,
  fresh: total.fresh + more.fresh,
})

export const inputTotal = (input: Input) => input.read + input.written + input.fresh

/** The tokens by model with one more answered request. */
export const addSpent = (spent: Spent[], model: string, usage: StepUsage): Spent[] => {
  const input = inputOf(usage)
  const known = spent.find(one => one.model === model) ?? { model, sent: 0, cached: 0, out: 0 }
  const sum = { model, sent: known.sent + inputTotal(input), cached: known.cached + input.read, out: known.out + (usage?.output_tokens ?? 0) }
  return [...spent.filter(one => one.model !== model), sum]
}

/** The percent of input read from the cache, the part a request is billed least for; null before any input. */
export const cacheShare = (input: Input): number | null => {
  const total = inputTotal(input)
  return total > 0 ? (input.read * 100) / total : null
}

/** A card after one of its model requests: its context is the latest step's whole input; output adds up. */
export const applyStep = (card: AgentCard, step: { model: string; usage: StepUsage; stopReason: string | null }): AgentCard => {
  const usage = step.usage ?? {}
  const ctx = inputTotal(inputOf(usage))
  return {
    ...card,
    model: card.model || step.model,
    steps: card.steps + 1,
    ctx: ctx > 0 ? ctx : card.ctx,
    out: card.out + (usage.output_tokens ?? 0),
    sent: card.sent + ctx,
    lastStop: step.stopReason,
  }
}

/** A wait this long is no longer a moment's: the pane puts it on top, and a notification may go out. */
export const LONG_WAIT_MS = 15_000

/** What a wait is on, in a word for the heading and in a sentence for an alert or a notification. */
export const waitWords = (on: string) => {
  const words = tr().core
  const waits: Record<string, { short: string; sentence: string } | undefined> = words.waits
  return waits[on] ?? words.waitOther
}

/** The session's wait on the person, from `session.state`: a wait that goes on keeps its start. */
export const waitingAfter = (
  waiting: Main['waiting'],
  state: { status: string; waitingFor?: string },
  now: number,
): Main['waiting'] => {
  if (state.status !== 'waiting') return null
  const on = state.waitingFor ?? 'input needed'
  return waiting && waiting.on === on ? waiting : { on, since: now }
}

const TRAIL_MS = 90 * 60_000
const MOST_TRAIL_POINTS = 40

/** Each window's trail after a reading: a point where its percent moved, a fresh trail where it fell (a new window). */
export const trailAfter = (
  trails: Usage['limitTrail'],
  limits: Usage['limits'],
  now: number,
): Usage['limitTrail'] =>
  Object.fromEntries(
    limits.map(limit => {
      const points = (trails[limit.kind] ?? []).filter(point => now - point.at <= TRAIL_MS)
      const last = points[points.length - 1]
      if (last && last.pct === limit.pct) return [limit.kind, points]
      const kept = last && limit.pct < last.pct ? [] : points
      return [limit.kind, [...kept, { at: now, pct: limit.pct }].slice(-MOST_TRAIL_POINTS)]
    }),
  )

type PromptCache = { isWarm: boolean; expiresAt?: number; ttl: string; lastMissCauses?: string[] }

/** The prompt cache as a measurement reports it; a measurement without one keeps what was known. */
export const cacheAfter = (cache: Usage['cache'], reported: PromptCache | undefined): Usage['cache'] =>
  reported
    ? { warmUntil: reported.isWarm ? (reported.expiresAt ?? null) : null, ttl: reported.ttl, missedFor: reported.lastMissCauses ?? [] }
    : cache

/** The used categories of a breakdown, the biggest first; the free space, the compaction reserve and deferred tools are no fill. */
export const partsOf = (breakdown: { categories?: { id?: string; name: string; tokens: number; kind: string }[] } | null | undefined) =>
  (breakdown?.categories ?? [])
    .filter(category => category.kind === 'used' && category.tokens > 0)
    .map((category): ContextPart => ({ id: category.id ?? category.name, name: category.name, tokens: category.tokens }))
    .sort((a, b) => b.tokens - a.tokens)

export const noteTool = (card: AgentCard, note: ToolNote): AgentCard => ({ ...card, tools: [...card.tools, note].slice(-MAX_TOOL_NOTES) })

export const faultKey = (surface: string, module: string) => `${surface}:${module.split(/[\\/]/).pop()}`

/** A resumed agent runs again with its clock from its first spawn. */
export const resumeCard = (card: AgentCard): AgentCard => ({ ...card, status: 'running', endedAt: null })

/** An id already in the list is that agent resumed: its card keeps its tallies, so no two cards share keys. */
export const addCard = (cards: AgentCard[], card: AgentCard): AgentCard[] => {
  if (!cards.some(known => known.id === card.id)) return [...cards, card].slice(-MAX_CARDS)
  return cards.map(known => {
    if (known.id !== card.id) return known
    return resumeCard({ ...known, description: card.description || known.description, model: card.model || known.model })
  })
}

export const stepLoop = (loops: Loop[], id: string, at: number): Loop[] => {
  const known = loops.find(loop => loop.id === id)
  const next = known
    ? loops.map(loop => (loop === known ? { ...loop, steps: loop.steps + 1, lastAt: at } : loop))
    : [...loops, { id, steps: 1, firstAt: at, lastAt: at, isDone: false }]
  return next.slice(-MAX_LOOPS)
}

const PROMPT_LINE_MAX = 70

/** A turn the engine opened with a tagged message (a subagent's hand-back, a task notification) is logged as that message's kind. */
export const promptLine = (text: string): { who: string; text: string } => {
  const tag = /^\s*<([a-z][\w-]*)/i.exec(text)?.[1]
  if (!tag) return { who: 'you', text: shorten(text, PROMPT_LINE_MAX) }
  const from = /\bfrom="([^"]+)"/.exec(text)?.[1]
  const kind = tag.replace(/[-_]/g, ' ')
  return { who: 'engine', text: shorten(from ? tr().core.taggedFrom(kind, from.slice(0, 8)) : kind, PROMPT_LINE_MAX) }
}

export const cardTitle = (card: AgentCard) => card.description || card.type
