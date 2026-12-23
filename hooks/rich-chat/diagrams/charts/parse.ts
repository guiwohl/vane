import type { Chart } from "./model";
import { parsePie } from "./parse-pie";
import { parseXyChart } from "./parse-xychart";

export function parseChart(source: string): Chart | undefined {
  return parseXyChart(source) ?? parsePie(source);
}
