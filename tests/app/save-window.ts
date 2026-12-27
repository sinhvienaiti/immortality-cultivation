/** One independent window. Atomic file replacement models a single storage item. */
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { commitBattle, resumeRewards } from "../../src/app/reward-journal";
import { loadKey } from "../../src/app/storage";
import { planGoals } from "../../src/app/goals";

const dir = process.argv[2]!;
const lock = join(dir, "writer");
let held = false;
const locks = {
  async request(_: string, write: () => boolean) {
    for (;;) {
      try { mkdirSync(lock); break; }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
      await new Promise(resolve => setTimeout(resolve, 1));
    }
    held = true;
    try { return write(); }
    finally { held = false; rmdirSync(lock); }
  },
};
Object.defineProperty(globalThis.navigator, "locks", { value: locks });

let stop = 0;
const disk = {
  getItem(key: string) {
    const path = join(dir, key);
    return existsSync(path) ? readFileSync(path, "utf8") : null;
  },
  setItem(key: string, text: string) {
    // Widen the race between choosing an empty slot and replacing its contents.
    if (key.includes("reward-pending") && text && !held)
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    const tmp = join(dir, String(process.pid));
    writeFileSync(tmp, text);
    renameSync(tmp, join(dir, key));
    // The process dies before acknowledging the write. A browser releases its lock on exit.
    if (stop > 0 && --stop === 0) {
      if (held) rmdirSync(lock);
      process.exit(82);
    }
    return true;
  },
};

const lookup = async (names: readonly string[]) => Object.fromEntries(names.map(w =>
  [w, { mastery: 70, due: false, dueMs: null, recalls: 2 }]));
process.on("message", async ({ i, cut }: { i: number; cut: number }) => {
  if (i === undefined) return;
  if (i < 0) {
    process.send!(await resumeRewards(disk, lookup));
    return;
  }
  const s = loadKey("save", disk).value;
  const name = "w" + String.fromCharCode(97 + Math.floor(i / 676), 97 + Math.floor(i / 26) % 26, 97 + i % 26);
  const plan = planGoals(s.goals, 1, { ward: false, picks: 0, mechanisms: 0, talisman: false, posture: false,
    numbered: false, boss: null, shortWords: true, longWords: true });
  await new Promise<void>(resolve => {
    process.once("message", () => resolve());
    process.send!("ready");
  });
  stop = cut;
  const ok = await commitBattle({
    summary: { id: "r" + i, mode: "heart", stage: "s", preset: "balanced", outcome: "victory", waves: 1,
      ticks: 1, kills: 0, stars: 1, words: 1, endedMs: i + 1, thuHach: 1, skills: [] },
    ticket: { countAtOpen: s.rewards?.count ?? 0, goals: { plan, playedAtOpen: i, evidence: { counts: { A01: 1 }, distinct: [name] } },
      data: { online: true, reviews: 0, saves: 0, streak: 1, words: [{ name, meaning: "từ", before: null, firstMs: i,
        clean: true, missed: false, corrected: false, fresh: true }] } },
  }, disk, lookup);
  stop = 0;
  process.send!(ok);
});
