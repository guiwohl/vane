/** The checks of the tool calls and the test runs. */
export const results = {
  allowed: 'allowed',
  approved: 'approved',
  asksYou: 'asks you',
  denied: 'denied',
  /** The name of the checks' row. */
  allowedName: 'Allowed',
  asks: (amount: number) => `${amount} asks you`,
  deniedCount: (amount: number) => `${amount} denied`,
  allowedCount: (amount: number) => `${amount} allowed`,
  passed: 'passed',
  failed: 'failed',
  skipped: 'skipped',
  result: 'Result',
  resultOf: (passed: number, failed: number, skipped: number) => `${passed} passed, ${failed} failed, ${skipped} skipped`,
  ended: 'Ended',
  took: (time: string) => `took ${time}`,
  andMore: (amount: number) => `and ${amount} more`,
  /** A run of another day: its date, then its time. */
  dayTime: (day: string, time: string) => `${day} ${time}`,
}
