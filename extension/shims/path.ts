/** Path joins for the browser bundle. The report text does not include these paths. */
export function join(...parts: string[]): string {
  return parts
    .filter((part) => part !== "")
    .join("/")
    .replace(/\/{2,}/g, "/");
}

export function dirname(path: string): string {
  const cut = path.lastIndexOf("/");
  return cut <= 0 ? "/" : path.slice(0, cut);
}

export function basename(path: string): string {
  const cut = path.lastIndexOf("/");
  return cut === -1 ? path : path.slice(cut + 1);
}

export function extname(path: string): string {
  const base = basename(path);
  const cut = base.lastIndexOf(".");
  return cut <= 0 ? "" : base.slice(cut);
}
