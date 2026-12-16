/** Enough of node:fs for the bundled engine to write a report in memory. The CLI keeps the real module. */
const files = new Map<string, string>();

function text(data: string | Uint8Array): string {
  return typeof data === "string" ? data : new TextDecoder().decode(data);
}

export function mkdirSync(_path: string, _opts?: { recursive?: boolean }): void {}

export function writeFileSync(path: string, data: string | Uint8Array): void {
  files.set(String(path), text(data));
}

export function readFileSync(path: string): string {
  const hit = files.get(String(path));
  if (hit === undefined) {
    const error = new Error(`ENOENT: ${path}`) as NodeJS.ErrnoException;
    error.code = "ENOENT";
    throw error;
  }
  return hit;
}

export function existsSync(path: string): boolean {
  return files.has(String(path));
}

export function copyFileSync(from: string, to: string): void {
  writeFileSync(to, readFileSync(from));
}

export function readdirSync(): string[] {
  return [];
}

export function statSync(path: string): { isDirectory: () => boolean; isFile: () => boolean; mtimeMs: number } {
  return { isDirectory: () => false, isFile: () => existsSync(path), mtimeMs: 0 };
}

export function unlinkSync(path: string): void {
  files.delete(String(path));
}

export function realpathSync(path: string): string {
  return String(path);
}
