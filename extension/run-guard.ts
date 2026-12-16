/**
 * Tells a running breakdown whether it is still the one the creator wants.
 * Clear data, or a newer run, makes it stale, so it must not save or show its report.
 */
export function runGuard(): { start: () => () => boolean; invalidate: () => void } {
  let generation = 0;
  return {
    start() {
      const mine = ++generation;
      return () => mine === generation;
    },
    invalidate() {
      generation += 1;
    },
  };
}
