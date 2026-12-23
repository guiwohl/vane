import { fieldsOf } from "./call-activity";
import { printable } from "./printable";

const ERROR_TAG = /<\/?tool_use_error>/g;
const TEXT_KEYS = ["content", "result", "stdout", "text", "filenames", "results"];

export function outputText(output: unknown): string {
  return printable(rawText(output))
    .replace(ERROR_TAG, "")
    .replace(/^\n+|\s+$/g, "");
}

function rawText(output: unknown): string {
  if (output === undefined || output === null) return "";
  if (typeof output === "string") return output;
  if (Array.isArray(output)) return output.map(rawText).filter(Boolean).join("\n");
  if (typeof output !== "object") return JSON.stringify(output);
  const fields = fieldsOf(output);
  if (typeof fields.stdout === "string" || typeof fields.stderr === "string")
    return [fields.stdout, fields.stderr].map(rawText).filter(Boolean).join("\n");
  if (typeof fields.title === "string" && typeof fields.url === "string")
    return `${fields.title}\n${fields.url}`;
  const key = TEXT_KEYS.find((name) => rawTextOrEmpty(fields[name]) !== "");
  return key === undefined ? JSON.stringify(output, null, 2) : rawText(fields[key]);
}

function rawTextOrEmpty(value: unknown): string {
  return typeof value === "string" || Array.isArray(value) ? rawText(value) : "";
}
