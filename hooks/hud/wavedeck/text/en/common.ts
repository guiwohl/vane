/** Words more than one panel says. */
export const common = {
  running: (amount: number) => `${amount} running`,
  /** Values one after the other, as a fact lists them. */
  list: (parts: string[]) => parts.join(', '),
}
