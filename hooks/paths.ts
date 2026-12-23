const WINDOWS_PATH = /^(?:[A-Za-z]:(?:[\\/]|$)|\\\\)/;
const GIT_BASH_DRIVE = /^\/([A-Za-z])(?=\/|$)/;
const DRIVE_ONLY = /^[A-Za-z]:$/;

export function isWindowsPath(path: string): boolean {
  return WINDOWS_PATH.test(path);
}

export function homeFolder(
  home: string | undefined,
  userProfile: string | undefined,
): string | undefined {
  return userProfile !== undefined && isWindowsPath(userProfile) ? userProfile : home;
}

export function comparablePath(path: string): string {
  return isWindowsPath(path) ? trimmedRoot(path).replaceAll("\\", "/").toLowerCase() : path;
}

export function isInside(path: string, root: string): boolean {
  const inner = comparablePath(path);
  const outer = comparablePath(root);
  return inner === outer || inner.startsWith(`${outer}/`);
}

export function folderName(path: string): string {
  return path.slice(lastSeparatorOf(path) + 1);
}

export function parentFolder(path: string): string {
  const parent = path.slice(0, Math.max(0, lastSeparatorOf(path)));
  return DRIVE_ONLY.test(parent) ? `${parent}/` : parent;
}

export function relativePath(path: string, cwd: string): string {
  const root = trimmedRoot(cwd);
  const isBelow = root !== "" && isInside(path, root) && path.length > root.length;
  return isBelow ? path.slice(root.length + 1) : path;
}

export function tildePath(path: string, home: string | undefined): string {
  const root = trimmedRoot(home ?? "");
  return root !== "" && isInside(path, root) ? `~${path.slice(root.length)}` : path;
}

export function nativePath(path: string, cwd: string): string {
  return isWindowsPath(cwd)
    ? path.replace(GIT_BASH_DRIVE, (_, drive: string) => `${drive.toUpperCase()}:`)
    : path;
}

export function fileUrl(path: string): string {
  if (!isWindowsPath(path)) return `file://${encodeURI(path)}`;
  const slashed = path.replaceAll("\\", "/");
  return slashed.startsWith("//") ? `file:${encodeURI(slashed)}` : `file:///${encodeURI(slashed)}`;
}

function lastSeparatorOf(path: string): number {
  return isWindowsPath(path)
    ? Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"))
    : path.lastIndexOf("/");
}

function trimmedRoot(path: string): string {
  return path.replace(isWindowsPath(path) ? /[\\/]+$/ : /\/+$/, "");
}
