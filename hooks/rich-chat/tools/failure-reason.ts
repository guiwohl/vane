import { kindOf } from "../../shared/tools";
import type { CallActivity } from "./call-activity";
import { outputText } from "./output-text";
import { printable } from "./printable";

const EXIT_LINE = /^Exit code \d+$/;
const USER_REJECTION = "The user doesn't want to";
const ERROR_LINE =
  /error|fail|expected|exception|fatal|panic|traceback|denied|refused|invalid|undefined|not found|no such|cannot|can't|✗|✘/i;

export function failureReason({ tool, output, script }: CallActivity): string {
  const text = printable(script?.outcome?.error || outputText(output));
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !EXIT_LINE.test(line));
  const [first = ""] = lines;
  if (first.startsWith(USER_REJECTION)) return "";
  if (kindOf(tool) !== "Bash") return first;
  return lines.findLast((line) => ERROR_LINE.test(line)) ?? lines.at(-1) ?? "";
}
