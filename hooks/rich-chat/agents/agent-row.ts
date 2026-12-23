import type { ChatAgent } from "../../../types";
import { isPathTool, kindOf } from "../../shared/tools";
import { fieldsOf } from "../tools/call-activity";
import type { CallActivity, Fields } from "../tools/call-activity";
import { shortPath } from "../tools/call-words";
import type { Places } from "../tools/call-words";
import { isRunning } from "./model";
import { safeLine } from "./safe-text";
import { stepOf } from "./step";

const STEP_CELLS = 60;

export function isAgentCall({ tool }: CallActivity): boolean {
  return kindOf(tool) === "Agent";
}

export function withAgent(call: CallActivity, agents: ChatAgent[], places: Places): CallActivity {
  const agent = agentOf(call, agents);
  if (agent === undefined) return call;
  const { startedAt, endedAt } = agent;
  if (isRunning(agent)) {
    const flying = { name: agent.name, step: stepOf(inPlaces(agent, places), STEP_CELLS) };
    return { ...call, state: "running", startedAt, endedAt: null, flying };
  }
  const timed = { ...call, startedAt, endedAt };
  if (call.state !== "done" || agent.status === "done") return timed;
  return {
    ...timed,
    state: agent.status === "failed" ? "failed" : "stopped",
    output: agent.answer,
  };
}

function inPlaces(agent: ChatAgent, places: Places): ChatAgent {
  const calls = agent.calls.map((one) =>
    isPathTool(one.tool) ? { ...one, target: shortPath(one.target, places) } : one,
  );
  return { ...agent, calls };
}

function agentOf(call: CallActivity, agents: ChatAgent[]): ChatAgent | undefined {
  const { agentId } = fieldsOf(call.output);
  if (typeof agentId === "string") return agents.find((agent) => agent.id === agentId);
  const name = spawnName(call.input);
  if (name === "") return undefined;
  const named = agents.filter(
    (agent) => agent.name === name && (call.state !== "running" || isRunning(agent)),
  );
  return named.length === 1 ? named[0] : undefined;
}

function spawnName({ name, description }: Fields): string {
  return lineOf(name) || lineOf(description);
}

function lineOf(value: unknown): string {
  return typeof value === "string" ? safeLine(value) : "";
}
