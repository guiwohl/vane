import type { EngineInterface, Hook, On, TurnUsage } from 'claude-code'

import type { AgentCard, Check, LogLine, Loop, Main } from './types'
import {
  DEFAULT_GATE,
  DEFAULT_MAIN,
  DEFAULT_TURN,
  EDIT_TOOLS,
  addCard,
  addInput,
  addSpent,
  afterCall,
  afterCompactHooked,
  afterCompactRead,
  afterFillRead,
  afterResponse,
  applyStep,
  askCompactAgain,
  bucketOf,
  cacheAfter,
  cardTitle,
  claimCompactRead,
  describeInput,
  fmtDuration,
  forgetCompactRead,
  inputOf,
  limitOf,
  listOf,
  normalizeCard,
  normalizeGate,
  normalizeLog,
  normalizeMain,
  normalizeTurn,
  normalizeTurns,
  normalizeUsage,
  noteTool,
  promptLine,
  receiptOf,
  recordCheck,
  redact,
  resumeCard,
  settleCheck,
  shorten,
  stepLoop,
  stepSpeed,
  stripControl,
  trailAfter,
  turnsAfter,
  waitingAfter,
} from './core'
import { afterStart } from './start'
import {
  CLOSED, getCards, getGate, getMain, getTurn, getUsage,
  updateAgents, updateGate, updateLoops, updateLog, updateMain, updateOpen, updateReceipt, updateTurn,
  updateTurns, updateUsage,
} from './store'
import { tr } from './text'

type StepEvent = Parameters<Hook<'turn.step'>>[1]
type StepNext = Parameters<Hook<'turn.step'>>[2]

const MAX_LOG_LINES = 60
/** vane keeps its own hook without a matcher on some of these events, and the engine takes one per plugin. */
const ANY = /./
const ANSWER_MAX = 400

async function say($: EngineInterface, who: string, text: string, kind: LogLine['kind'] = 'info', agentId: string | null = null) {
  const line: LogLine = { at: await $.clock.now(), who, text, kind, agentId }
  await updateLog($, lines => [...normalizeLog(lines), line].slice(-MAX_LOG_LINES))
}

async function whoIs($: EngineInterface, agentId: string | undefined) {
  if (!agentId) return 'main'
  const card = (await getCards($)).find(known => known.id === agentId)
  return card ? shorten(cardTitle(card), 14) : 'agent'
}

const mapCards = ($: EngineInterface, change: (card: AgentCard) => AgentCard) =>
  updateAgents($, cards => listOf<unknown>(cards).map(normalizeCard).map(change))

const dropLoop = ($: EngineInterface, id: string) => updateLoops($, loops => listOf<Loop>(loops).filter(loop => loop.id !== id))

export async function resetAll($: EngineInterface) {
  await updateMain($, stored => {
    const main = normalizeMain(stored)
    return { ...DEFAULT_MAIN, model: main.model }
  })
  await updateGate($, () => DEFAULT_GATE)
  await updateAgents($, () => [])
  await updateLoops($, () => [])
  await updateLog($, () => [])
  await updateTurn($, () => DEFAULT_TURN)
  await updateReceipt($, () => null)
  await updateTurns($, () => [])
  await updateOpen($, () => CLOSED)
  // The context gauge waits for the next measurement rather than showing the pre-clear fill.
  await updateUsage($, usage => ({ ...normalizeUsage(usage), pct: null, tokens: null }))
}

/** A `summary` breakdown estimates locally and sends no request; until the host gives one, the gauge stays on the model's window. */
async function readCompactWindow($: EngineInterface, window: number) {
  const reading = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
  await updateUsage($, usage => afterCompactRead(normalizeUsage(usage), window, reading?.context.breakdown))
}

/** Read fresh, not from the last measurement: the receipt subtracts two of these. */
async function costNow($: EngineInterface): Promise<number | null> {
  const usage = await $.session.usage().catch(() => null)
  return usage?.cost?.usd ?? null
}

function watchSession(on: On) {
  on('session.start', { cwd: ANY }, async ($, e, next) => {
    // A host without usage (headless, an SDK host, a session not yet bound) just starts without it.
    const live = await $.session.usage().catch(() => null)
    // A resumed session has a fill to draw already, so its compaction window is read now; any other start
    // forgets the last reading (the setting may have changed) for the first measurement to read.
    const resumedWindow = live && live.context.tokens !== undefined && live.context.window > 0 ? live.context.window : 0
    if (live) {
      await updateUsage($, usage => ({
        ...normalizeUsage(usage),
        pct: live.context.percent ?? null,
        tokens: live.context.tokens ?? null,
        window: live.context.window,
        compactFor: resumedWindow,
        compactMisses: 0,
        hasFill: live.context.tokens !== undefined,
        costUsd: live.cost?.usd ?? null,
        limits: live.rateLimits.map(limitOf),
      }))
    }
    const done = await next(e)
    if (resumedWindow > 0) {
      await readCompactWindow($, resumedWindow)
    }
    await afterStart($)
    return done
  })

  on('session.end', { reason: ANY }, async ($, e, next) => {
    if (e.reason === 'clear') {
      await resetAll($)
    }
    // The process goes on in another conversation, whose first request may find no fill: no compaction.
    if (e.reason === 'clear' || e.reason === 'resume') await updateUsage($, usage => ({ ...normalizeUsage(usage), hasFill: false }))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    // The compaction window is read once per turn and model window (a breakdown estimates every category each
    // time): claimed in the same write, so no two reads overlap.
    let isClaimed = false
    const now = await $.clock.now()
    const limits = e.rateLimits.map(limitOf)
    await updateUsage($, stored => {
      const claim = claimCompactRead(normalizeUsage(stored), e.context.window)
      isClaimed = claim.isClaimed
      return {
        ...claim.usage,
        pct: e.context.percent ?? null,
        tokens: e.context.tokens ?? null,
        window: e.context.window,
        costUsd: e.cost?.usd ?? null,
        limits,
        limitTrail: trailAfter(claim.usage.limitTrail, limits, now),
        cache: cacheAfter(claim.usage.cache, e.promptCache),
      }
    })
    const done = await next(e)
    if (isClaimed) {
      await readCompactWindow($, e.context.window)
    }
    return done
  })

  on('session.compact', { trigger: ANY }, async ($, e, next) => {
    // Any compaction reaching this hook, a subagent's or a precompute too, means the guard isn't in the way.
    if (!(await getUsage($)).isCompactHooked) await updateUsage($, usage => afterCompactHooked(normalizeUsage(usage)))
    const done = await next(e)
    // A skip is a veto, by a plugin or a blocking PreCompact hook: the conversation stays as it was.
    if (!done.skip && !e.agentId && e.trigger !== 'precompute') {
      const now = await $.clock.now()
      await updateUsage($, stored => {
        const usage = normalizeUsage(stored)
        return { ...usage, compactions: usage.compactions + 1, lastCompactAt: now }
      })
      await say($, 'main', tr().log.compacted(e.trigger))
    }
    return done
  })

  on('session.state', async ($, e, next) => {
    const done = await next(e)
    const now = await $.clock.now()
    await updateMain($, stored => {
      const main = normalizeMain(stored)
      const waiting = waitingAfter(main.waiting, e, now)
      return waiting === main.waiting ? main : { ...main, waiting }
    })
    return done
  })
}

async function noteMainModel($: EngineInterface, e: StepEvent): Promise<boolean> {
  let isNewModel = false
  await updateMain($, stored => {
    const main = normalizeMain(stored)
    isNewModel = main.model !== '' && main.model !== e.model
    return { ...main, model: e.model, effort: String(e.effort ?? main.effort), steps: main.steps + 1 }
  })
  return isNewModel
}

/**
 * Whether the context has a fill. Under the built-in guard session.compact never runs here, so a request
 * that finds the context emptied after a response came back follows a compaction.
 */
async function followFill($: EngineInterface): Promise<boolean> {
  const [before, live, at] = await Promise.all([getUsage($), $.session.usage().catch(() => null), $.clock.now()])
  if (!live) return before.hasFill
  const hasLiveFill = live.context.tokens !== undefined
  const read = afterFillRead(before, hasLiveFill, at)
  if (read.usage === before) return read.usage.hasFill
  let isCompaction = false
  await updateUsage($, stored => {
    const again = afterFillRead(normalizeUsage(stored), hasLiveFill, at)
    isCompaction = again.isCompaction
    return again.usage
  })
  if (isCompaction) await say($, 'main', tr().log.compactedEstimated)
  return read.usage.hasFill
}

/** One answered request's input, for the session and the turn; its response also carried the limits as of now. */
async function noteInput($: EngineInterface, usage: TurnUsage) {
  const input = inputOf(usage)
  const [now, { startedAt }] = await Promise.all([$.clock.now(), getTurn($)])
  await updateMain($, stored => {
    const main = normalizeMain(stored)
    const since = main.since ?? (startedAt || now)
    return { ...main, input: addInput(main.input, input), spent: addSpent(main.spent, usage.model, usage), since }
  })
  await updateTurn($, stored => {
    const turn = normalizeTurn(stored)
    return { ...turn, input: addInput(turn.input, input) }
  })
  await updateUsage($, usage => ({ ...normalizeUsage(usage), limitsAt: now }))
}

async function* stepOfMain($: EngineInterface, e: StepEvent, next: StepNext) {
  // The model is known when the request starts; a long first request shouldn't read "—".
  if (await noteMainModel($, e)) await updateUsage($, usage => forgetCompactRead(normalizeUsage(usage)))
  const hadFill = await followFill($)
  // Time the response as it passes: its first piece that is neither the engine's envelope nor the stop.
  // One clock read in the stream and nothing stored until it has ended.
  const sentAt = await $.clock.now()
  let firstAt: number | null = null
  const response = next(e)
  for await (const chunk of response) {
    if (firstAt === null && chunk.kind !== 'engine' && chunk.kind !== 'stop') firstAt = await $.clock.now()
    yield chunk
  }
  const result = await response.result
  const speed = result.usage ? stepSpeed(sentAt, firstAt) : null
  if (speed) await updateMain($, main => ({ ...normalizeMain(main), speed }))
  if (result.usage) await noteInput($, result.usage)
  // Marked here, not at the next request: two compactions can come with one response between them.
  if (result.usage && !hadFill) await updateUsage($, usage => afterResponse(normalizeUsage(usage)))
  return result
}

/** A step from an agent whose card finished means it was resumed (SendMessage): it runs again. */
async function resumeFinishedCard($: EngineInterface, id: string) {
  const card = (await getCards($)).find(known => known.id === id)
  if (!card || card.status === 'running') return
  // Flipped in the write: two steps of one resumed run log it once.
  let isResumed = false
  await mapCards($, known => {
    if (known.id !== id || known.status === 'running') return known
    isResumed = true
    return resumeCard(known)
  })
  if (!isResumed) return
  await say($, await whoIs($, id), tr().log.resumed, 'info', id)
}

async function* stepOfAgent($: EngineInterface, e: StepEvent, next: StepNext, id: string) {
  await resumeFinishedCard($, id)
  const result = yield* next(e)
  if (result.usage) await noteInput($, result.usage)
  const cards = await getCards($)
  if (cards.some(card => card.id === id)) {
    const step = { model: e.model, usage: result.usage, stopReason: result.stopReason }
    await mapCards($, card => (card.id === id ? applyStep(card, step) : card))
    if (result.stopReason === 'max_tokens') await say($, await whoIs($, id), tr().log.hitMaxTokens, 'error', id)
  } else {
    const now = await $.clock.now()
    await updateLoops($, loops => stepLoop(listOf<Loop>(loops), id, now))
  }
  return result
}

async function logOpeningText($: EngineInterface, text: string) {
  // Masked before the cut, so a key the cut would split is masked whole.
  const line = promptLine(redact(text))
  await say($, line.who, line.text)
}

async function finishMainTurn($: EngineInterface, e: { durationMs: number; reason: string }) {
  const [turn, cards, cost] = await Promise.all([getTurn($), getCards($), costNow($)])
  const receipt = receiptOf(turn, {
    durationMs: e.durationMs,
    agentsSince: cards.filter(card => card.spawnedAt >= turn.startedAt).length,
    costNow: cost,
    reason: e.reason,
  })
  await updateReceipt($, () => receipt)
  const now = await $.clock.now()
  await updateTurns($, stored => turnsAfter(normalizeTurns(stored), receipt, now))
  await updateMain($, main => ({ ...normalizeMain(main), isRunning: false }))
}

function agentStatusOf(reason: string) {
  if (reason === 'answer') return 'done'
  return reason === 'aborted' ? 'stopped' : 'failed'
}

async function finishAgentTurn(
  $: EngineInterface,
  id: string,
  e: { durationMs: number; reason: string; answer: string },
) {
  const now = await $.clock.now()
  const cards = await getCards($)
  if (!cards.some(card => card.id === id)) {
    const finish = (loop: Loop) => (loop.id === id ? { ...loop, isDone: true, lastAt: now } : loop)
    await updateLoops($, loops => listOf<Loop>(loops).map(finish))
    return
  }
  const status = agentStatusOf(e.reason)
  await mapCards($, card => (card.id === id ? { ...card, status, endedAt: now, answer: shorten(redact(e.answer), ANSWER_MAX) } : card))
  // This run's own length: a resumed agent's card clock also spans the idle time between runs.
  const words = tr().log
  const text = status === 'done' ? words.done(fmtDuration(e.durationMs)) : status === 'stopped' ? words.stopped : words.failed
  await say($, await whoIs($, id), text, status === 'done' ? 'done' : 'error', id)
}

function watchTurns(on: On) {
  on('turn.start', { turnId: ANY }, async ($, e, next) => {
    // A subagent's turn (its first run, or a resume by SendMessage) is its card's, not the main turn's.
    if (e.agentId !== undefined) {
      const started = await next(e)
      await followAgentRun($, e.agentId)
      return started
    }
    const [now, cost] = await Promise.all([$.clock.now(), costNow($)])
    await updateTurn($, () => ({ ...DEFAULT_TURN, startedAt: now, costAtStart: cost }))
    await updateMain($, main => ({ ...normalizeMain(main), isRunning: true }))
    await updateUsage($, usage => askCompactAgain(normalizeUsage(usage)))
    if (e.text) await logOpeningText($, e.text)
    return next(e)
  })

  on('turn.step', { model: ANY }, async function* ($, e, next) {
    if (!e.agentId) return yield* stepOfMain($, e, next)
    return yield* stepOfAgent($, e, next, e.agentId)
  })

  on('turn.complete', { turnId: ANY }, async ($, e, next) => {
    const done = await next(e)
    if (!e.agentId) {
      await finishMainTurn($, e)
      return done
    }
    await finishAgentTurn($, e.agentId, e)
    return done
  })
}

/** An ask settled by this call is written; any other call writes nothing. */
async function settleAsk($: EngineInterface, id: string, didRun: boolean) {
  const gate = await getGate($)
  if (settleCheck(gate, id, didRun) === gate) return
  await updateGate($, stored => settleCheck(normalizeGate(stored), id, didRun))
}

/** The log keeps what is worth a glance: refusals, errors and edits; the rest is on the cards. */
function callLine(text: string, outcome: { didRun: boolean; hasFailed: boolean; isEdit: boolean }) {
  if (!outcome.didRun) return { text: tr().log.callDenied(text), kind: 'error' as const }
  if (outcome.hasFailed) return { text, kind: 'error' as const }
  return outcome.isEdit ? { text, kind: 'info' as const } : null
}

function watchTools(on: On) {
  // tool.check carries no loop id; the tool.call around it does, keyed by the call's id.
  const callLoop = new Map<string, string | null>()

  on('tool.check', { tool: ANY }, async ($, e, next) => {
    const verdict = await next(e)
    if (!e.tool_use_id) return verdict
    const check: Check = {
      id: e.tool_use_id,
      tool: e.tool,
      bucket: bucketOf(e.tool),
      verdict: verdict.decision === 'allow' ? 'rule' : verdict.decision,
      inSubagent: Boolean(callLoop.get(e.tool_use_id)),
      detail: shorten(describeInput(e.tool, e.input), 90),
      at: await $.clock.now(),
    }
    await updateGate($, gate => recordCheck(normalizeGate(gate), check))
    if (verdict.decision === 'deny') await say($, 'gate', tr().log.deniedByRule(check.detail), 'error')
    return verdict
  })

  on('tool.call', { tool: ANY }, async ($, e, next) => {
    callLoop.set(e.tool_use_id, e.agentId ?? null)
    const ran = await next(e).finally(() => callLoop.delete(e.tool_use_id))
    const didRun = ran.deny === undefined
    await settleAsk($, e.tool_use_id, didRun)
    if (String(e.tool) === 'SubagentHandback') return ran
    if (e.tool === 'Agent') return ran
    const hasFailed = didRun && ran.isError === true
    const isEdit = !hasFailed && didRun && EDIT_TOOLS.has(e.tool)
    const inMain = !e.agentId
    if (isEdit || hasFailed || (inMain && (await getTurn($)).errorStreak > 0)) {
      await updateTurn($, turn => afterCall(normalizeTurn(turn), { inSubagent: !inMain, hasFailed, isEdit }))
    }
    const text = shorten(describeInput(e.tool, e), 64)
    if (e.agentId) {
      const id = e.agentId
      await mapCards($, card => (card.id === id ? noteTool(card, { tool: e.tool, text, isError: hasFailed || !didRun }) : card))
    }
    const line = callLine(text, { didRun, hasFailed, isEdit })
    if (line) await say($, await whoIs($, e.agentId), line.text, line.kind, e.agentId ?? null)
    return ran
  })
}

/**
 * A subagent's run begins. Its first makes its card; a later run of a card is a resume, which
 * its first step tells. Read from the engine's list of agents: a hook where a subagent is offered or spawned could refuse it.
 */
async function followAgentRun($: EngineInterface, id: string) {
  const info = (await $.agent.list().catch(() => [])).find(agent => agent.id === id)
  // A workflow's agent is not listed: its steps count it as a loop.
  if (!info) return
  if ((await getCards($)).some(card => card.id === id)) return
  const card: AgentCard = {
    ...normalizeCard({}),
    id,
    type: info.name ?? info.type,
    model: info.model ?? '',
    // Kept whole for the expanded card, so masked and cleaned here rather than by a cut.
    description: stripControl(redact(info.description)),
    spawnedAt: await $.clock.now(),
  }
  await dropLoop($, id)
  await updateAgents($, stored => addCard(listOf<unknown>(stored).map(normalizeCard), card))
}

/** The data hooks: every one passes its event on, and what the pane draws is only what they store. */
export function collect(on: On) {
  watchSession(on)
  watchTurns(on)
  watchTools(on)
}
