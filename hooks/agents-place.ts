import { isWindowsPath, parentFolder } from "./paths";

export type Place = { root: string; branch: string };

const FILE_FIELDS = ["file_path", "notebook_path"];
const LEADING_CD = /^\s*cd\s+(?:"((?:\/|[A-Za-z]:[\\/])[^"]*)"|((?:\/|[A-Za-z]:[\\/])[^\s"&;|]+))/;

export function directoryOf(call: object): string | undefined {
  const fields = call as Record<string, unknown>;
  const command = fields.command;
  const cd = typeof command === "string" ? LEADING_CD.exec(command) : null;
  const moved = cd?.[1] ?? cd?.[2];
  if (moved) return moved;
  const file = FILE_FIELDS.map((name) => fields[name]).find(
    (value): value is string =>
      typeof value === "string" && (value.startsWith("/") || isWindowsPath(value)),
  );
  return file === undefined ? undefined : parentFolder(file) || undefined;
}
