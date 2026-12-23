/** What the pane says of itself. */
export const commands = {
  notShown: (reason: string) => `Wavedeck is waiting for room: ${reason}`,
  couldNotDraw: (reason: string) => `Wavedeck could not draw this: ${reason}`,
  moreRunning: (amount: number) => `+${amount} more running`,
  tooLow: 'the window is too low for the rest',
}
