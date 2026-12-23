const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The windows of the limits: when they start anew, how fast they are used. */
export const limits = {
  fiveHours: '5 hours',
  sevenDays: '7 days',
  spend: 'Spend',
  ended: 'ended, no new reading since',
  /** `day` 0 is Sunday, as Date.getDay counts. */
  dayTime: (day: number, time: string) => `${DAYS[day]} ${time}`,
  /** `month` 0 is January, as Date.getMonth counts. */
  date: (month: number, day: number) => `${MONTHS[month]} ${day}`,
  minutes: (amount: number) => `${amount} min`,
  hours: (amount: number) => `${amount} h`,
  days: (amount: number) => `${amount} d`,
  daysHours: (days: number, hours: number) => `${days} d ${hours} h`,
  hoursMinutes: (hours: number, minutes: number) => `${hours} h ${minutes} min`,
  spanDays: (amount: number) => `${amount} days`,
  spanHours: (amount: number) => `${amount} hours`,
  lastsFor: (span: string) => `≈${span} left`,
  /** After the time of a reset: `→ 19:10, in 3 h`. */
  inTime: (span: string) => `, in ${span}`,
  resets: 'Resets',
  resetsAt: (when: string, until: string) => `${when}, in ${until}`,
  atThisPace: 'At this pace',
  runsOutAt: (when: string) => `it runs out at ${when}`,
  usedByThen: (percent: number) => `${percent}% used by then`,
  lastMinutes: (minutes: number) => `Last ${minutes} min`,
  nothingUsed: 'nothing used',
  recentRunsOutAt: (when: string) => `at that pace it runs out at ${when}`,
  recentUsedByThen: (percent: number) => `at that pace ${percent}% used by then`,
}
