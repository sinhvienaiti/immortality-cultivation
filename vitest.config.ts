// Only the game tests. The shared kit has its own suite.
import { relative, resolve } from "node:path";
import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import measured from "./scripts/checks/durations.json";

// Loaded wall ms, including imports and suite hooks. Use a stable key for
// ties: the four commands may have different discovery order and caches.
const times: Record<string, number> = measured;
const key = (file: TestSpecification) => relative(file.project.config.root, file.moduleId).replaceAll("\\", "/");
const weight = (file: TestSpecification) => times[key(file)] ?? 1;

class GameSequencer extends BaseSequencer {
  override async sort(files: TestSpecification[]) {
    return [...files].sort((a, b) => weight(b) - weight(a) || key(a).localeCompare(key(b), "en"));
  }

  override async shard(files: TestSpecification[]) {
    const shard = this.ctx.config.shard;
    if (shard?.count !== 4) return super.shard(files);
    const sums = [0, 0, 0, 0];
    return (await this.sort(files)).filter(file => {
      const index = sums.indexOf(Math.min(...sums));
      sums[index]! += weight(file);
      return index + 1 === shard.index;
    });
  }
}

// Reuse V8 bytecode across isolated Node forks, never module state.
process.env.NODE_COMPILE_CACHE ??= resolve("node_modules/.vite/ic-bytecode");
const perf = process.env.IC_TEST_GROUP === "perf";
export default defineConfig({
  test: {
    name: perf ? "perf" : "rules",
    include: [perf ? "tests/**/*.perf.ts" : "tests/**/*.test.ts"],
    pool: "forks",
    runner: "./scripts/checks/runner.ts",
    isolate: true,
    globalSetup: ["./scripts/checks/watch.ts"],
    fileParallelism: !perf,
    sequence: { sequencer: GameSequencer },
    environment: "node",
    setupFiles: ["./tests/limits.ts"],
    // The watchdog covers collection, hooks, tests and their child processes.
    testTimeout: 0,
    hookTimeout: 0,
  },
});
