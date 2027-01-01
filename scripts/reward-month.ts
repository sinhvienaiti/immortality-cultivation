/** Offline cohort. Real deck, word allocation, typing, ledger and learning core.
 * One 60 second wave per match. Cast resolution and outcomes are scripted. */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { applyLearningEvents, createEmptyLearningProfile, type LearningEvent } from "../../../shared/learning/core.mjs";
import { lookupLearningRecords } from "../../../shared/learning/query.mjs";
import { GAME_ID } from "../src/content/rules";
import { DEFAULT_SKILLS } from "../src/content/data/skill-registry";
import { THANH_THACH_AI as stage } from "../src/content/data/stage-m0a";
import type { SimEvent } from "../src/content/types";
import { createWorld } from "../src/sim/world";
import { stepWords, typeKey, onCastSettled } from "../src/sim/words";
import { createNewWordLedger } from "../src/typing/new-word-ledger";
import { rememberMistakes } from "../src/typing/practice";
import { loadDeckSource } from "../src/app/learning";
import { snapshot, battleEvidence } from "../src/app/reward-battle";
import { countGoals } from "../src/app/goal-counter";
import { activeGoals, goalAccess, planGoals } from "../src/app/goals";
import { freshProgress, playedCount, settle, type MatchSummary } from "../src/app/progress";
import { award } from "../src/app/rewards";
import { collections, spirits, type SpiritBook } from "../src/app/word-spirits";

// Same Node-only font hook as scripts/balance/survival-bot.ts.
const css = registerHooks({ load: (url, context, next) => url.endsWith(".css")
  ? { format: "module", source: "export {};", shortCircuit: true } : next(url, context) });
const { loadMatch, defaultMatchDeps } = await import("../src/app/app");
css.deregister();

const entries = [1, 2].flatMap(level => {
  const file = new URL("../../../shared/vocabulary/levels/00" + level + ".json", import.meta.url);
  return JSON.parse(readFileSync(file, "utf8")).entries.map((w: object) => ({ ...w, level }));
});
const start = Date.UTC(2026, 11, 21, 8);
const iso = (n: number) => new Date(n).toISOString();
for (const wpm of [25, 35, 70]) {
  let save = freshProgress(), book: SpiritBook = {}, profile = createEmptyLearningProfile(iso(start));
  let serial = 0, nearest = Infinity, first = 0, totalNew = 0;
  const blank: number[] = [], empty: number[] = [];
  const ledger = createNewWordLedger({ v: 1, entries: [] });
  const mistakes = new Map<string, number>();
  console.log("Từ/phút", wpm);
  for (let day = 1; day <= 30; day++) {
    let born = 0, goals = 0;
    for (let match = 0; match < 3; match++) {
      const now = start + (day - 1) * 86400000 + match * 360000;
      const endedMs = now + 60000;
      const lookup = (entityIds: readonly string[], at: number) => lookupLearningRecords(profile,
        { entityType: "vocabulary", entityIds: [...entityIds] }, iso(at));
      const source = await loadDeckSource(1, { nowMs: now, excludeMature: true,
        loadEntries: async () => entries, lookup: async ids => lookup(ids, now) });
      const { header } = loadMatch({ mode: "survival", seed: 80800 + day * 3 + match, stage, preset: "balanced",
        arena: "open", spawn: "front", pacing: true, mistakes: mistakes.keys(),
        loadout: { guard: "ward", tamPhap: "kiem-tam", skills: DEFAULT_SKILLS },
        profile: { e: wpm, a: 950, cv: 250 }, level: 1, dueCount: source.dueCount, records: source.records, nowMs: now },
        { ...defaultMatchDeps(), ledger: () => ledger });
      const world = createWorld(stage, header.seed, header);
      world.phase = "wave";
      world.waves.index = 1;
      const plan = planGoals(save.goals, now, goalAccess(header, stage));
      const ids = header.deck.map(w => w.wordId);
      const before = snapshot(lookup(ids, now), now)!;
      const fresh = new Set(header.deck.filter(w => w.group === "new" && !w.assumed).map(w => w.wordId));
      const events: SimEvent[] = [];
      const emit = (e: object) => events.push({ tick: world.tick, ...e } as SimEvent);
      emit({ type: "phase", phase: "wave" });
      emit({ type: "wave-start", wave: 1 });
      const samples: LearningEvent[] = [];
      const seen = new Map<string, number>();
      const words = new Map<string, { wordId: string; count: number; errors: number }>();
      const keyTicks = 720 / wpm;
      let time = 0, actionId = 0;
      while (time < 3600) {
        world.tick = Math.floor(time);
        stepWords(world);
        const candidates = world.words.live.filter(w => w.kind === "slot" && w.state === "ready" && w.kitSlot >= 0);
        const target = candidates.sort((a, b) => a.born - b.born || a.index - b.index)[0];
        if (!target?.slot) { time += 6; continue; }
        const { slot, text } = target;
        if (time + keyTicks * text.length > 3600) break;
        const mistake = ++serial % (wpm === 25 ? 8 : wpm === 35 ? 12 : 20) === 0;
        for (const ch of mistake ? text[0] + (text[1] === "z" ? "x" : "z") + text.slice(1) : text) {
          time += keyTicks;
          world.tick = Math.floor(time);
          typeKey(world, { type: "key", seat: 0, letter: ch.charCodeAt(0) - 97,
            ms: now + Math.floor(time * 1000 / 60), aim: null, origin: { x: 0, z: 0 } });
        }
        if (target.state === "held") {
          onCastSettled(world, { seat: 0, slot, heldUntil: -1 }, "resolved");
          emit({ type: "cast", seat: 0, slot, actionId: ++actionId, state: "resolved" });
        }
        for (const e of world.events.drain()) {
          const at = now + Math.round(e.tick * 1000 / 60);
          if (e.type === "word-first-seen") {
            if (ledger.take(e.wordId, at, e.channel)) totalNew++;
            seen.set(e.wordId, at);
          }
          if (e.type !== "word-complete") continue;
          events.push(e);
          const prev = words.get(e.wordId);
          words.set(e.wordId, { wordId: e.wordId, count: 1 + (prev?.count ?? 0), errors: e.errors + (prev?.errors ?? 0) });
          if (e.scored) samples.push({ version: 1, gameId: GAME_ID, entityId: e.wordId, entityType: "vocabulary",
            activityType: "typing-skill", result: e.errors ? "wrong" : "correct", occurredAt: iso(at),
            responseMs: e.responseMs, hintUsed: e.hintUsed, replayUsed: false });
        }
      }
      emit({ type: "wave-end", wave: 1 });
      rememberMistakes(mistakes, [...words.values()]);
      profile = applyLearningEvents(profile, samples);
      const result: MatchSummary = { id: "day-" + day + "-" + match, endedMs, outcome: match === 0 ? "defeat" : "victory",
        mode: "survival", stage: stage.id, preset: "balanced", ticks: 3600, waves: 1, kills: 0, words: world.stats.words,
        stars: 0, skills: [], thuHach: 0 };
      const settled = settle(save, result, { plan, playedAtOpen: playedCount(save), evidence: countGoals(events, result.outcome) });
      const data = battleEvidence(events, 0, before, fresh, id => source.gloss.get(id) ?? null, seen, now);
      const awards = award(save, settled, result, plan.day, data, book, snapshot(lookup(ids, endedMs), endedMs));
      born += awards.events.filter(e => e.type === "spirit-born").length;
      save = awards.save;
      book = awards.book;
      if (day === 1 && !match) {
        first = save.goals!.latest.length;
        console.log("Trận đầu", result.words, save.goals!.latest);
      }
      goals += save.goals!.latest.length;
      const upcoming = activeGoals(save.goals, plan).slice(0, 3);
      if (day <= 14) {
        nearest = Math.min(nearest, upcoming.filter(g => g.value > 0).length);
        if (match === 2 && [1, 7, 14].includes(day)) console.log("Tiến độ", day, upcoming.map(g => g.id+" "+g.value+"/"+g.min));
      }
    }
    if (!born) blank.push(day);
    if (!goals && day <= 14) empty.push(day);
    const rows = spirits(book, start + day * 86400000);
    console.log([day, goals, born, rows.length, rows.filter(s => s.rank === 4).length,
      collections(book).filter(s => !s.missing.length).length, save.vanKhi, totalNew].join(" | "));
  }
  console.log({ first, nearest, empty, blank });
  if (first < 3 || first > 5 || nearest < 3 || empty.length || !totalNew) process.exitCode = 1;
}
