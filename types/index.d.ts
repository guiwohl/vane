export type RereadState = {
  seen: { key: string; hash: string; told: boolean }[];
  suppressed: number;
};

export type ChatCall = {
  startedAt: number;
  endedAt: number | null;
};

export type ChatInner = {
  tool: string;
  input: unknown;
  output: unknown;
  isErrored: boolean;
};

export type ChatScript = {
  id: string;
  evalId: number | null;
  startedAt: number;
  endedAt: number | null;
  isUnseen: boolean;
  hasOutcome: boolean;
  calls: { id: string; startedAt: number }[];
};

export type ChatOutcome = { log: string; result: string; error: string };

export type ChatFlow = { notes: string[]; tightRows: string[] };

export type ChatTurnEnd = { endedAt: number; durationMs: number };

export type ChatAgentCall = { id: string; tool: string; target: string };

export type ChatAgent = {
  id: string;
  name: string;
  status: "running" | "done" | "failed" | "stopped";
  startedAt: number;
  endedAt: number | null;
  calls: ChatAgentCall[];
  answer: string;
};

export type WdBucket = "file" | "shell" | "other";

/** rule: settings allowed it. ask: put to the decider, outcome pending. cleared: asked, then ran. deny: refused. */
export type WdVerdict = "rule" | "ask" | "cleared" | "deny";

export type WdMain = {
  model: string;
  effort: string;
  steps: number;
  isRunning: boolean;
  /** The main loop's last answered request: time to its first piece of response; null until one is measured. */
  speed?: { ttftMs: number } | null;
  /** What the session waits on the person for (`session.state`'s `waitingFor`), and since when; null while it works or rests. */
  waiting: { on: string; since: number } | null;
  /** The input tokens of every request of this session, main loop and agents, by how the prompt cache served them. */
  input: WdInput;
  /** The tokens of the same requests by the model that answered, and when the first of them was asked; null before it. */
  spent: WdSpent[];
  since: number | null;
};

/** Tokens of one model: all its input, the part of it the cache served, and what it wrote. */
export type WdSpent = { model: string; sent: number; cached: number; out: number };

/** Input tokens by how the prompt cache served them: read from it, written to it, or neither. */
export type WdInput = { read: number; written: number; fresh: number };

/** A limit's reading at a moment: the trail its recent pace is measured on. */
export type WdLimitPoint = { at: number; pct: number };

/** One category of the context as /context lists it (`System tools`, `Messages`), estimated. */
export type WdContextPart = { id: string; name: string; tokens: number };

export type WdUsage = {
  pct: number | null;
  tokens: number | null;
  window: number;
  /** The window the host measures context against when auto-compaction is on and it is smaller than the model's; else null. */
  compactWindow: number | null;
  /** The fill at which Claude Code compacts by itself; null with auto-compaction off or before a reading. */
  compactAt: number | null;
  /** The model window `compactWindow` was read for, so a model switch reads it again; 0 = to be read. */
  compactFor: number;
  /** Reads for this model window that came back with no breakdown or failed; it stops asking at 3. */
  compactMisses: number;
  costUsd: number | null;
  /** `resetsAt`: when the window resets, in ms since the epoch; null when the API gave no time. */
  limits: { kind: string; pct: number; resetsAt?: number | null }[];
  compactions: number;
  lastCompactAt: number | null;
  /** `compactions` counts main-loop requests that found the context emptied (afterFillRead), not session.compact calls. */
  isCompactEstimate: boolean;
  /** session.compact has reached this mod: from then on the count is that hook's alone. */
  isCompactHooked: boolean;
  /** A main-loop response has come back since the context last started over, so `$.session.usage()` reports a fill. */
  hasFill: boolean;
  /** When a response last came back: the limits are as of then, and another session may have used them since. */
  limitsAt: number | null;
  /** Each window's readings of about the last hour, by `kind`, one point per change. */
  limitTrail: Record<string, WdLimitPoint[]>;
  /** What fills the context, from the last breakdown; empty before one. */
  parts: WdContextPart[];
  /** The prompt cache: until when it is warm (null when cold or unknown), its lifetime, and why it last missed. */
  cache: { warmUntil: number | null; ttl: string; missedFor: string[] };
};

export type WdCheck = {
  id: string;
  tool: string;
  bucket: WdBucket;
  verdict: WdVerdict;
  inSubagent: boolean;
  detail: string;
  at: number;
};

export type WdTally = { rule: number; ask: number; cleared: number; deny: number };

export type WdGate = { recent: WdCheck[]; totals: Record<WdBucket, WdTally> };

export type WdToolNote = { tool: string; text: string; isError: boolean };

export type WdAgentCard = {
  id: string;
  type: string;
  model: string;
  description: string;
  status: string;
  spawnedAt: number;
  endedAt: number | null;
  /** The agent's context now: input + cache read + cache write of its latest step. */
  ctx: number;
  /** Output tokens summed over its steps. */
  out: number;
  /** Input tokens summed over its steps, cached or not: its share of the session's. */
  sent: number;
  steps: number;
  lastStop: string | null;
  tools: WdToolNote[];
  answer: string;
};

/** A model loop whose id matches no card: a workflow agent, a compaction or a memory fork. */
export type WdLoop = {
  id: string;
  steps: number;
  firstAt: number;
  lastAt: number;
  isDone: boolean;
};

export type WdLogLine = {
  at: number;
  who: string;
  text: string;
  agentId: string | null;
  kind: "info" | "error" | "done";
};

export type WdTurn = {
  edits: number;
  errorStreak: number;
  errors: number;
  startedAt: number;
  costAtStart: number | null;
  input: WdInput;
};

export type WdReceipt = {
  durationMs: number;
  agents: number;
  edits: number;
  errors: number;
  costDelta: number | null;
  reason: string;
  input: WdInput;
};

/** A main turn that has ended, as the history of turns keeps it: the newest last. */
export type WdPastTurn = {
  endedAt: number;
  durationMs: number;
  edits: number;
  errors: number;
  costDelta: number | null;
  reason: string;
};

/** One run of tests. `at` is when it ended, in ms since the epoch; `names` are the first that failed. */
export type WdTestRun = {
  name: string;
  passed: number;
  failed: number;
  skipped: number;
  seconds: number;
  at: number;
  names: string[];
};

/** A run of another coding agent, Codex. */
export type WdOutsideRun = {
  id: string;
  /** The run whose agent this is; null for a run started by hand or by a program. */
  parent: string | null;
  /** What it was asked; empty until the tool has written that down. */
  title: string;
  status: "running" | "done" | "failed" | "stopped";
  startedAt: number;
  endedAt: number | null;
  ctx: number;
  /** The model's context window; 0 where the tool does not say it. */
  window: number;
  /** The tokens of the whole run: all its input, the part of it the cache served, and what it wrote; 0 where not known. */
  sent: number;
  cached: number;
  out: number;
  model: string;
  effort: string;
  cwd: string;
  /** The last things it did. */
  tools: WdToolNote[];
  /** The start of its last message, or why it failed; empty while it has neither. */
  answer: string;
};
/** A window of another tool's limits. `at` is when the tool reported it; it does so only while it works. */
export type WdOutsideLimit = {
  pct: number;
  resetsAt: number | null;
  minutes: number;
  at?: number;
};
export type WdCodex = {
  model: string;
  effort: string;
  /** The person's plan, as the tool names it; empty where it has not said. */
  plan: string;
  limits: WdOutsideLimit[];
  runs: WdOutsideRun[];
};

/** The last readings, the newest last; `n` counts all of them, so that the cells of a chart keep their bounds. */
export type WdTrend = {
  n: number;
  cpu: number[];
  gpu: number[];
  context: { at: number; tokens: number }[];
  log?: WdLogTrend;
};
/** How much was logged in every 20 seconds; `i` is the time divided by them. */
export type WdLogTrend = {
  since: number;
  last: number;
  ticks: { i: number; n: number; bad: number }[];
};
/** One reading of machine.py. Sizes are bytes as [used, total]; a source that failed is null. */
export type WdSnap = {
  trend?: WdTrend;
  ram: [number, number] | null;
  commit: [number, number] | null;
  cpu: number | null;
  threads: number;
  gpu: { pct: number; temp: number; watts: number; vram: [number, number] } | null;
  disks: { letter: string; free: number; total: number }[];
  top: { name: string; count: number; bytes: number }[];
  /** `branch` is empty outside git. `changed` is null where git did not answer, `ahead` where there is nowhere to push;
   *  `files` and `toPush` hold the first few. */
  place: {
    root: string;
    folder: string;
    branch: string;
    lastCommit: string;
    changed: number | null;
    new: number;
    files: string[];
    ahead: number | null;
    behind: number;
    upstream: string;
    toPush: string[];
  } | null;
  /** Null where Codex is not installed and has told nothing in the last days. */
  codex: WdCodex | null;
  /** What the other tools spent in this project since `Main.since`, by model; null or absent before that. */
  spent?: { codex: WdSpent[] } | null;
  /** False where the terminal's font is known to have no Nerd Font icons; else null. */
  hasIcons?: boolean | null;
  error: string | null;
};

/** The key of the row whose details are unfolded. */
export type WdOpen = { row: string | null };

export type GdHistoryEntry = {
  /** Shell-history number, 1-based, never reused within a session. */
  n: number;
  /** The prompt row's transcript id (`session.append` uuid); '' when it was read back without one. */
  uuid: string;
  text: string;
  at: number;
};

export type GdSectionKey = "main" | "procs" | "history";

export type GdCollapsed = Partial<Record<GdSectionKey, boolean>>;

/**
 * `agent`: the process whose timeline replaces the list, '' for the list. `allProcs`: every process
 * as a paged list instead.
 * `collapsed`: the sections folded to their header; optional, so a view stored before it still reads.
 */
export type GdView = {
  histOffset: number;
  agent: string;
  allProcs: boolean;
  procOffset: number;
  collapsed?: GdCollapsed;
};

export type GdActivityKind =
  "idle" | "requesting" | "thinking" | "responding" | "tool-input" | "tool-use";

export type GdActivity = { kind: GdActivityKind; tool: string; target: string; since: number };

export type GdToolState = "run" | "ok" | "err" | "deny";

export type GdToolRow = {
  id: string;
  tool: string;
  target: string;
  state: GdToolState;
  /** 0 when the call was read back from a conversation, which keeps no times. */
  startedAt: number;
  ms: number | null;
};

export type GdLastTurn = {
  durationMs: number;
  tools: number;
  errors: number;
  reason: string;
  endedAt: number;
};

/** The graph's closed columns, oldest first: output tokens in each, and how long each lasted. */
export type GdFlowCols = { cols: number[]; ms: number[] };

export type GdMain = {
  model: string;
  isRunning: boolean;
  turnStartedAt: number;
  activity: GdActivity;
  /** The current turn's main-loop tool calls, oldest first. */
  tools: GdToolRow[];
  /** A copy of the graph's columns for a reload, written when it stops or first draws; the live ones stay in the module. */
  flow: GdFlowCols;
  lastTurn: GdLastTurn | null;
  /** The running turn's id, what `$.turn.abort` takes; '' between turns. */
  turnId: string;
};

export type GdTodoStatus = "pending" | "in_progress" | "completed";

export type GdTodo = { id: string; text: string; status: GdTodoStatus };

/** `active`: what the in-progress task is doing, shown beside the gauge; `activeId` names that task. */
export type GdTodos = { items: GdTodo[]; active: string; activeId: string };

/** What the main loop did to each file it touched (READ, EDITED, CREATED, DELETED bits), by a hash of its path: no path is kept. */
export type GdFileMarks = Record<string, number>;

export type GdProcKind = "agent" | "workflow" | "wfagent" | "shell" | "monitor";

/** htop's letters: Running, Sleeping (waiting), eXited, Zombie (failed or killed). */
export type GdProcState = "R" | "S" | "X" | "Z";

export type GdProc = {
  /** agentId for agents, the task id for shells and monitors, the run id for workflows. */
  id: string;
  /** What a task notification names it by. */
  taskId: string;
  kind: GdProcKind;
  /** The workflow run of a workflow agent, the agent that spawned a nested one or a command; '' at the top. */
  parent: string;
  type: string;
  task: string;
  state: GdProcState;
  /** Why it ended, when it did not end cleanly: `exit 1`, `killed`, `error`. */
  why: string;
  startedAt: number;
  endedAt: number | null;
  changedAt: number;
  tokOut: number;
  ctx: number;
  steps: number;
  lastText: string;
  /** A background command its agent's final answer ends, with no notification after it. */
  endsWithParent: boolean;
  /** An agent the session started in the background, which alone can be stopped by its id; absent on a process stored before this field. */
  isBackground?: boolean;
};

/**
 * One process's tool calls, kept apart from `procs` so a call writes only its own process's value:
 * the newest few, and how many it made in all.
 */
export type GdTimeline = { calls: GdToolRow[]; total: number };

export type GdFx = { frame: number };

declare module "claude-code" {
  interface PluginState {
    vane: {
      sessionColor: string;
      theme: string;
      transcriptPath: string;
      reread: RereadState;
      chatOpen: StateFamily<string[]>;
      chatCall: StateFamily<ChatCall | null>;
      chatInner: StateFamily<ChatInner | null>;
      chatOutcome: StateFamily<ChatOutcome | null>;
      chatScripts: ChatScript[];
      chatTurnEnds: ChatTurnEnd[];
      chatFlow: ChatFlow;
      chatLatestRow: string;
      chatAgents: ChatAgent[];
      wdMain: WdMain;
      wdUsage: WdUsage;
      wdGate: WdGate;
      wdAgents: WdAgentCard[];
      wdLoops: WdLoop[];
      wdLog: WdLogLine[];
      wdTurn: WdTurn;
      wdReceipt: WdReceipt | null;
      wdTurns: WdPastTurn[];
      wdSnap: Shaped<WdSnap | null>;
      wdOpen: Shaped<WdOpen>;
      wdDotnet: Shaped<WdTestRun | null>;
      wdPalette: "dark" | "light";
      gdHistory: Shaped<readonly GdHistoryEntry[]>;
      gdView: Shaped<GdView>;
      gdMain: Shaped<GdMain>;
      gdTodos: Shaped<GdTodos>;
      gdFiles: Shaped<GdFileMarks>;
      gdProcs: Shaped<readonly GdProc[]>;
      gdTimeline: StateFamily<GdTimeline>;
      gdFx: Shaped<GdFx>;
      rrVersion: number;
    };
  }
}
