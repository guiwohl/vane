import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The rows of the agents and of Codex, and what they unfold. */
export const agents = {
  agent: 'agent',
  starting: 'starting…',
  share: 'Share',
  shareOf: (percent: number) => `${percent}% of the session's input tokens`,
  kind: 'Kind',
  started: 'Started',
  /** `wrote` is the tokens the agent wrote, or '' before it wrote any. */
  startedWith: (time: string, steps: number, wrote: string) =>
    `${time}, ${steps} ${plural(steps, { one: 'step', other: 'steps' })}${wrote ? `, wrote ${wrote} tokens` : ''}`,
  model: 'Model',
  folder: 'Folder',
  context: 'Context',
  contextOf: (used: string, window: string, percent: number) => `${used} of ${window}, ${percent}%`,
  tokens: 'Tokens',
  tokensOf: (sent: string, wrote: string) => `${sent} in, ${wrote} out`,
  plan: 'Plan',
  reported: 'Reported',
  ago: (span: string) => `${span} ago`,
  window: 'Window',
  reset: 'reset',
  idle: 'idle',
}
