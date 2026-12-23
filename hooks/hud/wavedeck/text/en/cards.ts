/** The cards of the desktop app: what their pictures say aloud. */
export const cards = {
  /** When a limit starts anew. */
  until: (when: string) => `until ${when}`,
  noReading: 'Claude’s first answer brings the readings',
  nothingYet: 'Nothing yet',
  /** Lines of the log: `5`, `in 10 min`. */
  linesIn: (amount: string, span: string) => `${amount} ${span}`,

  // What a picture says to a reader that cannot see it
  share: (name: string, percent: number) => `${name}: ${percent}%`,
  /** `passed`: how much of the window's time has gone by. */
  shareAtTime: (name: string, percent: number, passed: number) => `${name}: ${percent}% used, ${passed}% of the time gone`,
  history: (name: string, now: number, peak: number) => `${name}: ${now}% now, ${peak}% at its highest`,
  lastChecks: (amount: number) => `the last checks, ${amount}`,

  // How an agent or a run stands
  runsNow: 'runs now',
  done: 'done',
  failed: 'failed',
  stopped: 'stopped',
}
