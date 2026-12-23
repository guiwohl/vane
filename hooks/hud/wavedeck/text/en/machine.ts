import { pluralFor } from '../plural'

const plural = pluralFor('en')

/** The computer's rows: memory, disks and the programs that hold the most. Row names take 9 cells. */
export const machine = {
  commit: 'Commit',
  free: 'Free',
  gb: 'GB',
  gigabytes: (amount: string) => `${amount} GB`,
  processes: (amount: number) => `${amount} ${plural(amount, { one: 'process', other: 'processes' })}`,
  disk: (letter: string) => `Disk ${letter}`,
  diskFree: (free: string, total: string) => `${free} of ${total} GB free`,
}
