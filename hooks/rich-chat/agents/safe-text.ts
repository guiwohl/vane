const MASK = "••••";
const SCANNED_CHARACTERS = 20_000;

const ANSI_SEQUENCE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const ERROR_TAG = /<\/?tool_use_error>/g;
const LINE_ENDING = /\r\n?/g;
const UNSAFE_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

const SECRET_NAME =
  "[\\w-]*(?:token|secret|passw(?:or)?d|passphrase|pwd|api[_-]?key|access[_-]?key|private[_-]?key|credential)[\\w-]*";
const VALUE = "(?:\"[^\"]*\"|'[^']*'|[^\\s\"',;&]+)";

const PRIVATE_KEY_BLOCK = /-----BEGIN[^-]*-----[\s\S]*?(?:-----END[^-]*-----|$)/g;
const KNOWN_TOKENS =
  /\b(?:(?:sk|pk|rk)[-_][\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abeprs]-[\w-]{10,}|A(?:KIA|SIA)[0-9A-Z]{16}|AIza[\w-]{30,}|npm_\w{20,}|hf_\w{20,}|eyJ[\w-]{8,}\.[\w-]+\.?[\w-]*)/g;
const KEPT_PREFIX_PATTERNS = [
  /(\bauthorization["']?\s*[:=]\s*["']?(?:(?:bearer|basic|token)\s+)?)[^\s"']+/gi,
  /(\bbearer\s+)[\w.~+/=-]{8,}/gi,
  new RegExp(`(${SECRET_NAME}["']?\\s*[:=]\\s*)${VALUE}`, "gi"),
  new RegExp(`(\\s--?${SECRET_NAME}\\s+)${VALUE}`, "gi"),
  /(\s(?:-u|--user)\s+["']?[^\s:"']+:)[^\s"']+/g,
  /(\b[a-z][\w+.-]*:\/\/[^\s:/@]*:)[^\s@/]+(?=@)/gi,
  /(\bmysql\w*\b[^\n]*?\s-p)[^\s]+/g,
];

export function safeText(text: string): string {
  const plain = text
    .slice(0, SCANNED_CHARACTERS)
    .replace(ANSI_SEQUENCE, "")
    .replace(ERROR_TAG, "")
    .replace(LINE_ENDING, "\n")
    .replace(UNSAFE_CHARACTERS, "");
  return KEPT_PREFIX_PATTERNS.reduce(
    (masked, pattern) => masked.replace(pattern, (_match, prefix: string) => `${prefix}${MASK}`),
    plain.replace(PRIVATE_KEY_BLOCK, MASK).replace(KNOWN_TOKENS, MASK),
  );
}

export function safeLine(text: string): string {
  return (
    safeText(text)
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .find((line) => line !== "") ?? ""
  );
}
