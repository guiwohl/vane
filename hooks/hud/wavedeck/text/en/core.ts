/** A wait in a word for the heading, and in a sentence for an alert or a notification. */
type Wait = { short: string; sentence: string }

/** Words of the session's state: what a wait is on, what opened a turn. */
export const core = {
  /** By what Claude Code says the session waits for. */
  waits: {
    'permission prompt': { short: 'permission', sentence: 'Claude waits for your permission' },
    'input needed': { short: 'an answer', sentence: 'Claude waits for your answer' },
    'dialog open': { short: 'a dialog', sentence: 'A dialog waits for you' },
    'goal proposal': { short: 'a goal', sentence: 'Claude proposes a goal and waits for you' },
    'sandbox request': { short: 'sandbox', sentence: 'Claude asks to work outside the sandbox' },
    'worker request': { short: 'a worker', sentence: 'A worker waits for you' },
  } satisfies Record<string, Wait>,
  /** A wait on something not named above. */
  waitOther: { short: 'you', sentence: 'Claude waits for you' } satisfies Wait,
  /** A turn the engine opened with a tagged message: its kind (from the tag) and the agent it came from. */
  taggedFrom: (kind: string, from: string) => `${kind} from ${from}`,
}
