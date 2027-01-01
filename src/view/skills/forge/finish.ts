/** Synchronous entry point for labs and workers. The live view can instead
 * give the very same iterator to backstage.steps before attaching the skill. */
export function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const current = steps.next();
    if (current.done) return current.value;
  }
}
