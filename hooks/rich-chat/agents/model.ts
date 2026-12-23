import type { ChatAgent, ChatAgentCall } from "../../../types";

export const NO_AGENTS: ChatAgent[] = [];

const KEPT_AGENTS = 60;
const KEPT_CALLS = 12;
const KEPT_ANSWER_CHARACTERS = 600;
const KEPT_LINE_CHARACTERS = 240;

type Spawn = { id: string; name: string; at: number };
type CallStart = { agentId: string; callId: string; tool: string; target: string };
type TurnEnd = { agentId: string; status: EndStatus; answer: string; at: number };
type EndStatus = Exclude<ChatAgent["status"], "running">;
type ListedAgent = { id: string; status: string };

const END_BY_LISTED_STATUS: Record<string, EndStatus | undefined> = {
  completed: "done",
  idle: "done",
  failed: "failed",
  killed: "stopped",
};

export function isRunning(agent: ChatAgent): boolean {
  return agent.status === "running";
}

export function spawned(agents: ChatAgent[], { id, name, at }: Spawn): ChatAgent[] {
  if (agents.some((agent) => agent.id === id)) return turnStarted(agents, id, at);
  const agent: ChatAgent = {
    id,
    name: name.slice(0, KEPT_LINE_CHARACTERS),
    status: "running",
    startedAt: at,
    endedAt: null,
    calls: [],
    answer: "",
  };
  return capped([...agents, agent]);
}

export function turnStarted(agents: ChatAgent[], id: string, at: number): ChatAgent[] {
  return changed(agents, id, (agent) =>
    isRunning(agent)
      ? agent
      : { ...agent, status: "running", startedAt: at, endedAt: null, answer: "" },
  );
}

export function callStarted(agents: ChatAgent[], start: CallStart): ChatAgent[] {
  const call: ChatAgentCall = {
    id: start.callId,
    tool: start.tool,
    target: start.target.slice(0, KEPT_LINE_CHARACTERS),
  };
  return changed(agents, start.agentId, (agent) => ({
    ...agent,
    calls: [...agent.calls, call].slice(-KEPT_CALLS),
  }));
}

export function callEnded(agents: ChatAgent[], agentId: string, callId: string): ChatAgent[] {
  return changed(agents, agentId, (agent) => ({
    ...agent,
    calls: agent.calls.filter(({ id }) => id !== callId),
  }));
}

export function turnEnded(agents: ChatAgent[], end: TurnEnd): ChatAgent[] {
  return changed(agents, end.agentId, (agent) =>
    isRunning(agent)
      ? {
          ...agent,
          status: end.status,
          endedAt: end.at,
          calls: [],
          answer: end.answer.slice(0, KEPT_ANSWER_CHARACTERS),
        }
      : agent,
  );
}

export function reconciled(
  agents: ChatAgent[],
  listed: readonly ListedAgent[],
  at: number,
): ChatAgent[] {
  return listed.reduce((current, { id, status }) => {
    const end = END_BY_LISTED_STATUS[status];
    return end ? turnEnded(current, { agentId: id, status: end, answer: "", at }) : current;
  }, agents);
}

function changed(
  agents: ChatAgent[],
  id: string,
  change: (agent: ChatAgent) => ChatAgent,
): ChatAgent[] {
  const known = agents.find((agent) => agent.id === id);
  if (known === undefined) return agents;
  const next = change(known);
  return next === known ? agents : agents.map((agent) => (agent === known ? next : agent));
}

function capped(agents: ChatAgent[]): ChatAgent[] {
  if (agents.length <= KEPT_AGENTS) return agents;
  const oldestEnded = agents.find((agent) => !isRunning(agent));
  return oldestEnded ? agents.filter((agent) => agent !== oldestEnded) : agents;
}
