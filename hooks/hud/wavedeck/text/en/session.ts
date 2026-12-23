import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The rows of the session: the turn, the context, the limits, the cost, the model, the project and its git. */
export const session = {
  // The turn heading
  waits: 'waits',
  waitsForYou: 'waits for you',
  working: 'working',
  idle: 'idle',
  lastTurnTook: (took: string) => `last turn ${took}`,
  running: (amount: number) => `${amount} running`,
  agentsRunning: (amount: number) => `${amount} ${plural(amount, { one: 'agent', other: 'agents' })} running`,
  failed: (amount: number) => `${amount} failed`,
  failedCalls: (amount: number) => `${amount} ${plural(amount, { one: 'failed call', other: 'failed calls' })}`,
  edits: (amount: number) => `${amount} ${plural(amount, { one: 'edit', other: 'edits' })}`,

  // The context
  context: 'Context',
  compactsAt: 'Compacts at',
  toCompaction: 'To compaction',
  free: 'Free',
  freeTokens: (amount: string) => `${amount} tokens`,
  atThisPace: 'At this pace',
  compactsIn: (time: string) => `compacts in about ${time}`,
  fullIn: (time: string) => `full in about ${time}`,
  modelWindow: 'Model window',
  compacted: 'Compacted',
  compactedTimes: (times: number, isEstimate: boolean, lastAt: string | null) =>
    `${times} ${plural(times, { one: 'time', other: 'times' })}${isEstimate ? ' (estimated)' : ''}${lastAt ? `, last at ${lastAt}` : ''}`,
  whatFillsIt: 'What fills it, estimated:',
  theRest: 'The rest',

  // Git
  git: 'Git',
  changed: 'changed',
  new: 'new',
  newFiles: (amount: number) => plural(amount, { one: 'new file', other: 'new files' }),
  toPush: 'to push',
  toPull: 'to pull',
  /** `changed` 0 or `fresh` 0 leaves its part out. */
  uncommitted: (changed: number, fresh: number) =>
    [...(changed ? [`${changed} changed`] : []), ...(fresh > 0 ? [`${fresh} new`] : [])].join(', '),
  notCommitted: 'Not committed',
  andMore: (amount: number) => `and ${amount} more`,
  toPushFact: 'To push',
  commits: (amount: number) => `${amount} ${plural(amount, { one: 'commit', other: 'commits' })}`,
  pushesTo: 'Pushes to',
  allCommitted: 'all committed',
  allPushed: 'all pushed',

  // The limits
  spendNote: "The gateway's estimate from token counts, not a bill.",
  reading: 'Reading',
  readingAt: (time: string, ago: string) => `at ${time}, ${ago} ago; other sessions may have used more`,
  window: 'Window',
  reset: 'reset',
  asOf: (time: string) => `as of ${time}`,

  // The cost
  cost: 'Cost',
  lastTurn: 'Last turn',
  /** `cost` null: the turn cost nothing that was counted. */
  lastTurnWas: (cost: string | null, took: string, edits: number, errors: number) =>
    `${cost ? `${cost}, ` : ''}${took}, ${edits} ${plural(edits, { one: 'edit', other: 'edits' })}, ${errors} ${plural(errors, { one: 'error', other: 'errors' })}`,
  thisSession: 'This session',
  /** After what the running turn has cost so far: `+$0.85 this turn`. */
  thisTurn: 'this turn',
  /** After a share of the input: `86% from cache`. */
  fromCacheShort: 'from cache',
  /** The sum has all of Claude's agents and models, and no other tool. */
  sessionCost: (cost: string) => `≈${cost}, an estimate, Claude with its agents`,
  tokensSince: (time: string) => `Tokens since ${time}:`,
  spentTokens: (sent: string, wrote: string, cached: string | null) => `${sent} in, ${wrote} out${cached ? `, ${cached} cached` : ''}`,
  together: 'Together',
  fromCache: 'From cache',
  /** Shares of the input the cache served, as percents already written; `lastTurn` null leaves it out. */
  cacheShare: (session: string, lastTurn: string | null) =>
    `${lastTurn ? `${session} this session, ${lastTurn} last turn` : `${session} this session`} of the input`,
  cacheWarm: 'Cache warm',
  warmUntil: (time: string, ttl: string | null) => `until ${time}${ttl ? `, kept ${ttl}` : ''}`,
  lastMiss: 'Last miss',

  // The model
  model: 'Model',
  firstToken: 'First token',
  firstTokenAfter: (seconds: string) => `after ${seconds} s`,

  // The project and its branch
  project: 'Project',
  branch: 'Branch',
  lastCommit: 'Last commit',
}
