import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The alerts on top of the pane: a head, a short one for a narrow pane, and what follows it. */
export const alerts = {
  memoryRunsOut: 'Memory is running out',
  memory: 'Memory',
  memoryUsed: (used: string, total: string) => `${used} of ${total} GB`,
  memoryHeld: (used: string, total: string, program: string, held: string) => `${used} of ${total} GB, ${program} holds ${held}`,
  testsFailed: (amount: number, suite: string) => `${amount} ${suite} ${plural(amount, { one: 'test', other: 'tests' })} failed`,
  failed: (amount: number) => `${amount} failed`,
  contextFull: (percent: number) => `Context is ${percent}% full`,
  context: (percent: number) => `Context ${percent}%`,
  runCompact: 'run /compact to make room',
  claudeSpend: 'Claude spend limit',
  claudeLimit: (span: string) => `Claude ${span}`,
  usedUntil: (percent: number, when: string) => `${percent}% used, resets ${when}`,
  used: (percent: number) => `${percent}% used`,
  diskLeft: (letter: string, free: string) => `Disk ${letter} has ${free} GB left`,
  disk: (letter: string, free: string) => `Disk ${letter} ${free} GB`,
}
