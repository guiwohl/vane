import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The pane's frame. */
export const frame = {
  /** What a chart says where it is drawn as a picture. */
  chartAlt: (readings: number, peak: number) =>
    `a chart of ${readings} ${plural(readings, { one: 'reading', other: 'readings' })}, the highest at ${peak}% of its height`,
}
