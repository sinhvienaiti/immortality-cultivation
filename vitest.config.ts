// Game tests only: src/kit/** keeps its own tests in shared/game-kit.
import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

// Keep these expensive suites off the shard running the 200-seed Twin Pearl sweep.
const firstShard = ["/tests/balance/human-match.test.ts", "/tests/sim/survival-waves-52.test.ts", "/tests/view/van-kiem-v13.test.ts"];

class GameSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]) {
    const shard = this.ctx.config.shard;
    const assigned = await super.shard(files);
    if (shard?.count !== 4) return assigned;
    const selected = new Set(assigned);
    return files.filter(file => firstShard.some(path => file.moduleId.endsWith(path))
      ? shard.index === 1 : selected.has(file));
  }
}

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    sequence: { sequencer: GameSequencer },
    environment: "node",
    // The shared WSL machine (7 GB, other lanes' Chrome and bots) runs property tests 2–3× slower than alone:
    // vitest's 5 s default made `pnpm check` flaky (boss Gọi Đàn over 20 seeds: 3 s alone, 5–8.5 s loaded).
    testTimeout: 20_000,
  },
});
