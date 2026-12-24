const WINDOWS_PATH = /^(?:[A-Za-z]:(?:[\\/]|$)|[\\/]{2}[^\\/])/;

export function isWindowsPath(path: string): boolean {
  return WINDOWS_PATH.test(path);
}

export function isInside(path: string, root: string): boolean {
  const inner = comparablePath(path);
  const outer = comparablePath(root);
  return inner === outer || inner.startsWith(`${outer}/`);
}

export function folderName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function relativePath(path: string, cwd: string): string {
  const root = trimmedRoot(cwd);
  const isBelow = root !== "" && isInside(path, root) && path.length > root.length;
  return isBelow ? path.slice(root.length + 1) : path;
}

export function homeFolder(home: string | undefined, userProfile: string | undefined): string {
  return (isWindowsPath(userProfile ?? "") ? userProfile : home) ?? "";
}

function comparablePath(path: string): string {
  return isWindowsPath(path) ? path.replaceAll("\\", "/").toLowerCase() : path;
}

function trimmedRoot(path: string): string {
  return path.replace(isWindowsPath(path) ? /[\\/]+$/ : /\/+$/, "");
}
