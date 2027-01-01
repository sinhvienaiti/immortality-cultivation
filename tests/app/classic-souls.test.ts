import { expect, it, vi } from "vitest";
import { runSurvival, survivalHeader } from "../../scripts/balance/survival-bot";
import { SOUL_RECORD } from "../../src/app/classic";
import { createMatchRunner, officialCheck, rebuild } from "../../src/app/match";
import { loadReplays, saveReplay } from "../../src/app/replay-store";
import { exportProgress, importProgress, saveFinishedMatch, saveResult } from "../../src/app/save";
import { loadKey, openLoadout, saveKey } from "../../src/app/storage";
import { admitNewSkills, defaultLoadout, migrateLoadout, pickSkill, skillSetOf } from "../../src/app/skill-loadout";
import { checkSkillSet, DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { collectSkills, summarizeMatch } from "../../src/app/progress";
import { classicPlan, newRewards } from "../../src/app/progress-screens";
import { openBattle } from "../../src/app/reward-battle";
import { quantizeOrigin } from "../../src/content/rules";
import { visibleGolden } from "../../src/sim/golden";
import { visibleSouls } from "../../src/sim/souls";
import { trackEffort } from "../../src/app/mastery";
import { starsFor } from "../../src/ui/results";
import { selectMode, THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { Replay, World } from "../../src/content/types";
import { book, key, match, memory, word } from "./save-never-lost-fixture";
import legacy from "../sim/fixtures/classic-before-souls-save.json";
import before from "../sim/fixtures/classic-before-souls.json";

it("preserves a veteran's profile, local vocabulary, equipped skills and separate Classic records through export", async () => {
  const db = memory();
  const stage = THANH_THACH_AI.id;
  // Frozen output from the old save encoder, including its original checksum and earned goals.
  db.data.set(key, JSON.stringify(legacy));
  expect(loadKey("save", db.store).from).toBe("key");
  const old = db.read();
  expect(old.goals?.rows.A01?.earnedMs).toBeGreaterThan(0);
  db.store.writeJson(book, { v: 1, words: [word("cold")] });
  const picks = admitNewSkills(defaultLoadout());
  expect(saveKey("loadout", picks, 0, db.store)).toBe(true);
  const equipped = skillSetOf(openLoadout(db.store));
  expect(equipped).toEqual(skillSetOf(picks));
  const fullBar = migrateLoadout({ ...picks, slots: [{ id: "ngu-kiem-quyet", since: 0 }, ...picks.slots] });
  expect(skillSetOf(fullBar!)).toEqual(equipped);
  const swap = pickSkill(picks, 2, equipped[3]);
  expect(skillSetOf(pickSkill(swap, 2, equipped[0]))).toEqual(equipped);
  const damaged = migrateLoadout({ ...picks, slots: [picks.slots[0], null, picks.slots[0]] });
  expect(checkSkillSet(skillSetOf(damaged!))).toBe(true);

  const result = { ...match(56), stage, souls: 1 as const, stars: 1, kills: 17, endedMs: old.updatedMs + 1000 };
  expect(await saveResult(result, db.store)).toBe(true);
  const restored = memory();
  expect(await importProgress(exportProgress(db.store), restored.store)).toBe(true);
  for (const { read } of [db, restored]) {
    const save = read();
    expect(save.records.survival).toEqual(old.records.survival);
    expect(save.records[SOUL_RECORD]).toMatchObject({ played: 1, won: 1, bestKills: 17, bestStars: 1 });
    expect(save.stars).toEqual({ [stage]: 3, [SOUL_RECORD]: 1 });
    expect(save.thuHach).toBe(old.thuHach + result.thuHach);
    expect(save.goals).toEqual(old.goals);
    expect(save.daoQua).toEqual(old.daoQua);
    expect(save.unlocks).toEqual(old.unlocks);
    expect(save.recent.slice(0, 2)).toEqual([result, old.recent[0]]);
  }
  expect(db.ids()).toEqual(["cold"]);
  expect(skillSetOf(loadKey("loadout", db.store).value)).toEqual(equipped);
});

it("replays a pre-switch save beside a new soul match, with each original pace and input log", async () => {
  const db = memory();
  // Exported by the pre-xg56 runner with a 12-word deck and a pace update.
  expect(await saveReplay("old", before as unknown as Replay, db.store)).toBe(true);
  const header = survivalHeader({ seed: 56, wpm: 35, preset: "balanced", policy: "stand", bot: "standard",
    arena: "open", skills: skillSetOf(defaultLoadout()), souls: 1, wordChain: 1, spacedPractice: true });
  const runner = createMatchRunner(header);
  runner.send({ type: "start" });
  for (let i = 0; i < 750; i++) {
    if (i === 420) runner.send({ type: "pace-update", seat: 0, kPm: 900 });
    const bubble = runner.world.souls![0]!.bubbles[0];
    if (i === 500 && bubble) for (const ch of bubble.text) runner.send({ type: "key", seat: 0,
      origin: { x: 0, z: 0 }, aim: null, ms: i * 16, letter: ch.charCodeAt(0) - 97 });
    runner.tick();
    runner.drain();
  }
  runner.stop();
  expect(runner.world.stats.words).toBeGreaterThan(0);
  const result = { ...match(56), souls: 1 as const, outcome: "retreat" as const };
  expect(await saveFinishedMatch(result, runner, db.store)).toEqual({ progress: true, replay: true });
  const rows = loadReplays(db.store);
  expect(rows.map(row => row.id)).toEqual([result.id, "old"]);
  for (const { id, replay } of rows) {
    const copy = rebuild(replay.header, replay.body, replay.tail.at(-1)!.tick, false);
    copy.stop();
    expect(!!copy.world.souls).toBe(id !== "old");
    expect(copy.tail).toEqual(replay.tail);
    expect(officialCheck(copy)?.same).toBe(true);
  }
});

it("settles a full Classic run from real events, including rewards and weekly evidence, exactly once", async () => {
  const db = memory();
  const opened = Date.UTC(2026, 11, 21);
  const used = new Set<string>();
  const options = { seed: 560001, wpm: 35, preset: "balanced", policy: "stand", bot: "standard", arena: "open",
    skills: skillSetOf(admitNewSkills(defaultLoadout())), souls: 1, wordChain: 1, spacedPractice: true,
    iceRain: "lotus", evenHits: 1, hitArea: 1, soulTrial: "type", recordLog: true } as const;
  let end!: World;
  let battle: ReturnType<typeof openBattle>;
  const effort = trackEffort(0);
  const run = runSurvival(options, world => {
    end = world;
    battle ??= openBattle(world.header, world.stage, 0, opened, () => null, "live", true);
    const events = world.events.lastTick();
    battle!.collect(events);
    effort.observe(events);
    collectSkills(used, events, 0);
    return false;
  });
  expect(run.outcome).toBe("victory");
  const ticket = battle!.close("victory");
  expect(ticket.goals.plan.access.boss).toBe(classicPlan(db.read()).access.boss);
  expect(ticket.goals.evidence.counts.A28).toBe(1);
  const summary = summarizeMatch(end, selectMode("survival"), 0, "victory", starsFor(run.hp, run.hpMax),
    used, "full-classic", opened + 600000);
  expect(summary.thuHach).toBeGreaterThan(0);
  const runner = { replay: () => ({ header: run.header, body: run.log!, tail: run.checkpoints }) };
  const result = { ...summary, effort: effort.finish(true) };
  for (let i = 0; i < 2; i++) {
    expect(await saveFinishedMatch(result, runner, db.store, ticket)).toEqual({ progress: true, replay: true });
    const saved = db.read();
    expect(saved.recent).toEqual([summary]);
    expect(saved.records[SOUL_RECORD]).toMatchObject({ won: 1, played: 1, bestStars: summary.stars });
    expect(saved.thuHach).toBe(summary.thuHach);
    expect(saved.rewards?.count).toBe(1);
    expect(saved.goals?.marks).toBe(1);
    expect(saved.goals?.rows.W01?.battles).toBe(1);
    expect(saved.cultivation).toBeDefined();
  }
  const entries = loadReplays(db.store);
  expect(entries).toHaveLength(1);
  const { replay } = entries[0]!;
  const copy = rebuild(replay.header, replay.body, run.endTick, false);
  expect(copy.hashes()).toEqual({ world: run.checkpoints.at(-1)!.world, local: run.checkpoints.at(-1)!.local });
});

it("keeps the earned golden sentence reason when projecting Paper Charm from the saved match", async ({ onTestFinished }) => {
  const db = memory();
  vi.stubGlobal("localStorage", db.store);
  onTestFinished(() => { vi.unstubAllGlobals(); });
  for (let i = 0; i < 2; i++) {
    const before = db.read();
    const opened = Date.UTC(2026, 11, 21, 0, i * 5);
    const header = survivalHeader({ seed: 930001 + i, wpm: 70, arena: "open", preset: "balanced",
      bot: "standard", policy: "stand", skills: DEFAULT_SKILLS, souls: 1, wordChain: 1,
      spacedPractice: true, iceRain: "lotus", evenHits: 1, hitArea: 1 });
    const runner = createMatchRunner({ ...header, spawn: "front" });
    const w = runner.world;
    const battle = openBattle(runner.header, w.stage, 0, opened, () => null, "live", true)!;
    const used = new Set<string>();
    let next = 0, word = "", words = 0, pick = -1;
    while (!runner.finished && w.tick < 15000) {
      if (w.cardOffer && w.cardOffer.pick !== pick) {
        pick = w.cardOffer.pick;
        runner.send({ type: "card", seat: 0, pick, choice: "pass" });
      } else if (w.phase === "wave" && w.tick >= next) {
        const g = visibleGolden(w, 0);
        if (!word && words < 7) word = visibleSouls(w, 0).find(b => b.from !== "seal")?.text ?? "";
        const ch = g && g.until >= 0 ? g.text[g.typed]!.toLowerCase() : word[0];
        if (ch) {
          const ms = Math.floor(w.tick * 1000 / 60);
          if (ch === " ") runner.send({ type: "golden-space", seat: 0, ms });
          else runner.send({ type: "key", seat: 0, ms, letter: ch.charCodeAt(0) - 97, origin: quantizeOrigin(runner.local), aim: null });
          if (!g) word = word.slice(1);
          next = w.tick + 9;
        }
      }
      runner.tick();
      const events = runner.drain();
      if (events.some(e => e.type === "word-complete")) words++;
      battle.collect(events);
      collectSkills(used, events, 0);
    }
    expect(w.phase).toBe("defeat");
    const ticket = battle.close("defeat");
    expect(ticket.countAtOpen).toBe(i);
    expect(ticket.goals.evidence.counts.A33).toBe(1);
    const summary = summarizeMatch(w, selectMode("survival"), 0, "defeat", 0, used, "gold-" + i, opened + 240000);
    expect((await saveFinishedMatch(summary, runner, db.store, ticket)).progress).toBe(true);
    const after = db.read();
    expect(after.goals?.rows.A33?.battles).toBe(i + 1);
    const gifts = newRewards(before, after).filter(item => item.id === "A33");
    expect(gifts).toHaveLength(i);
    if (i === 1) {
      const line = after.rewards?.lines?.find(item => item.code === "A33");
      expect(line?.reason).toContain("finished a golden sentence.");
      expect(gifts[0]?.reason).toBe(line?.reason);
      const stale = { ...after, rewards: { ...after.rewards!, match: "previous" } };
      const fallback = newRewards(before, { ...after, rewards: undefined });
      expect(newRewards(before, stale).find(g => g.id === "A33")?.reason)
        .toBe(fallback.find(g => g.id === "A33")?.reason);
    }
  }
});
