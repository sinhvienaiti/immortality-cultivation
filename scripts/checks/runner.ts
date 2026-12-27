import { VitestTestRunner, type VitestRunner } from "vitest/runners";
import { getFn } from "vitest/suite";

// Vitest 3 sends progress asynchronously. A long synchronous test can
// otherwise block receipt of an already-sent reply until its 60 s RPC
// timer fires. Drain outstanding reports first, preserving all RPC errors.
export default class GameRunner extends VitestTestRunner {
  private readonly pending = new Set<Promise<void>>();

  onBeforeRunFiles() {
    const runner: VitestRunner = this;
    const update = runner.onTaskUpdate!;
    runner.onTaskUpdate = (packs, events) => {
      const reply = update.call(runner, packs, events);
      this.pending.add(reply);
      const done = () => this.pending.delete(reply);
      reply.then(done, done);
      return reply;
    };
  }

  runTask: NonNullable<VitestRunner["runTask"]> = async test => {
    while (this.pending.size) await Promise.all(this.pending);
    // Use the same wrapped test (including fixtures) as Vitest's default runner.
    const run = getFn(test);
    if (!run) throw Error("Missing test function: " + test.name);
    await run();
  };
}
