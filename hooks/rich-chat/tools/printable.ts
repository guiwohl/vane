const TERMINAL_SEQUENCE = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-_])/g;
const UNDRAWABLE = /[^\P{Cc}\n]/gu;
const TAB = "  ";

export function printable(text: string): string {
  return text
    .replace(TERMINAL_SEQUENCE, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, TAB)
    .replace(UNDRAWABLE, "");
}
