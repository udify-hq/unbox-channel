/** Injected so the bundled engine sees Node 22 and can read UNBOX_CACHE_DIR. Not a banner: imports are hoisted. */
export const process = {
  env: {} as Record<string, string | undefined>,
  versions: { node: "22.18.0" },
  platform: "linux",
  argv: [] as string[],
  cwd: (): string => "/",
};
