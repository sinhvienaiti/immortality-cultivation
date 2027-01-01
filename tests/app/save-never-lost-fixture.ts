import { readBook } from "../../src/app/garden-book";
import { beginPath } from "../../src/app/path-run";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { exportProgress } from "../../src/app/save";
import { loadKey, storageKey } from "../../src/app/storage";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { contentHash, SAVE } from "../../src/content/rules";

const key = storageKey("save"), book = SAVE.prefix + "garden-book";
const slots = [key, key + ".bak", key + ".bak2"];
const pack = (data: object) => JSON.stringify({ ...data, checksum: contentHash([data]) });
const word = (wordId: string) => ({ wordId, text: "cold", vi: "lạnh", due: 0, missed: true });
const match = (n: number): MatchSummary => ({ id: "game-" + n, mode: "survival", stage: "s", preset: "balanced",
  outcome: "victory", ticks: 100, waves: 3, kills: 1, words: 7, stars: 2, skills: [], thuHach: 7, endedMs: n + 1 });
const start = { runId: "first", seed: 9, preset: "balanced", skills: DEFAULT_SKILLS } as const;
const run = beginPath(start);
let base = freshProgress();
for (let n = 0; n < 40; n++) base = settle(base, match(n));
base = { ...base, revision: 40 };

function memory() {
  const data = new Map<string, string>();
  const store = {
    blocked: (_k: string) => false,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) { if (store.blocked(k)) return false; data.set(k, v); return true; },
    readJson: (k: string) => JSON.parse(data.get(k) ?? "null"),
    writeJson: (k: string, v: unknown) => store.setItem(k, JSON.stringify(v)),
    commitItem: (k: string, text: string) => store.setItem(k, text),
  };
  const read = () => loadKey("save", store).value;
  return { store, data, read, local: store, exported: () => JSON.parse(exportProgress(store)),
    played: () => read().records.survival?.played ?? 0, ids: () => readBook(store).map(w => w.wordId) };
}

export { key, book, slots, pack, word, match, start, run, base, memory };
