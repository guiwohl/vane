import { isWindowsPath } from "./paths";

export function transcriptSearch(entry: string, transcriptPath: string): string[] {
  return isWindowsPath(transcriptPath)
    ? ["findstr", "/R", `/C:${entry.replaceAll('"', ".")}`, transcriptPath.replaceAll("/", "\\")]
    : ["grep", "-a", entry, transcriptPath];
}
