import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The load charts and what their details say. The words under a tall chart's name take 9 cells. */
export const charts = {
  peak: (percent: number) => `peak ${percent}%`,
  minutes: (minutes: number) => `${minutes} min`,
  hours: (hours: number) => `${hours} h`,
  hoursMinutes: (hours: number, minutes: number) => `${hours} h ${minutes} min`,
  highest: 'Highest',
  highestInLast: (percent: number, span: string) => `${percent}% in the last ${span}`,
  highestInLastMinute: (percent: number) => `${percent}% in the last minute`,
  onAverage: 'On average',
  busy: 'Busy',
  busyThreads: (busy: number, threads: number) => `about ${busy} of ${threads} ${plural(threads, { one: 'thread', other: 'threads' })}`,
  temperature: 'Temperature',
  power: 'Power',
  watts: (watts: number) => `${watts} W`,
  inMinutes: (minutes: number) => `in ${minutes} min`,
}
