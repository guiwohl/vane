import { fieldsOf } from "./call-activity";

export function rowText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      const { text, content: nested } = fieldsOf(block);
      return typeof text === "string" ? text : rowText(nested);
    })
    .join("\n");
}

const BARE_OUTCOME_PREFIX = "script_";

export function bareOutcomesIn(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  return content.flatMap((block) => {
    const { tool_use_id: id, content: outcome } = fieldsOf(block);
    const isBare = typeof id === "string" && id.startsWith(BARE_OUTCOME_PREFIX);
    return isBare ? [rowText(outcome)] : [];
  });
}
