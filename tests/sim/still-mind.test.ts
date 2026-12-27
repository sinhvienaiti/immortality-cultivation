// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import baseline from "./fixtures/xa52-still-mind.json";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TALISMAN_RULES } from "../../src/content/rules";
import type { ReplayEntry, World } from "../../src/content/types";
import { emit } from "../../src/sim/events";
import { mmToU } from "../../src/sim/fixed";
import { hashWorldHex, hashLocalHex, hashedFloats, HASH_SKIP } from "../../src/sim/hash";
import { stepStillMind } from "../../src/sim/still-mind";
import { survivalDamageTaken } from "../../src/sim/survival-strike";
import { allocBeast, createWorld, stepMatch, runLog } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { damagePlayer, strikePlayer } from "../../src/local/zones";
import { runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { stepWords } from "../../src/sim/words";

function setup(preset: World["preset"] = "balanced") {
  const header = testHeader({ mode: "survival", skillMode: "talisman", preset, deck: coldDeck() });
  const w = createWorld(stage, header.seed, header); w.phase = "wave"; stepWords(w); return w;
}
function key(w: World, seat = 0) {
  const word = w.words.live.find(w => w.seat === seat && w.kind === "slot" && w.slot === 1)!;
  emit(w, { type: "word-progress", seat, word: word.index, typed: 1, result: "lock", letter: 0 });
}
function ticks(w: World, count: number, typing = true, movingMm = 0) {
  for (let i = 0; i < count; i++) {
    if (typing) key(w);
    w.heroes![0]!.x += mmToU(movingMm);
    stepStillMind(w); w.events.endTick?.(); w.tick++;
  }
}
describe("612 Still Mind Aegis", () => {
  it("builds at exactly 60/150/240 stationary typing ticks and stays capped", () => {
    const w = setup(), s = w.stillMind![0]!;
    ticks(w, 59); expect(s.layers).toBe(0);
    ticks(w, 1); expect(s.layers).toBe(1);
    ticks(w, 89); expect(s.layers).toBe(1);
    ticks(w, 1); expect(s.layers).toBe(2);
    ticks(w, 89); expect(s.layers).toBe(2);
    ticks(w, 1); expect(s.layers).toBe(3);
    ticks(w, 500); expect(s.layers).toBe(3);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
    expect(w.events.drain().filter(e => e.type === "still-mind" && e.stage === "layer").map(e => e.type === "still-mind" ? e.layers : -1)).toEqual([1, 2, 3]);
  });
  it("does not build without typing; the 90-tick window expires precisely", () => {
    const w = setup(); ticks(w, 300, false); expect(w.stillMind![0]!.stillTicks).toBe(0);
    key(w); ticks(w, 90, false); expect(w.stillMind![0]!.stillTicks).toBe(90);
    ticks(w, 1, false); expect(w.stillMind![0]!.stillTicks).toBe(0);
  });
  it("ignores Backspace, non-slot progress and non-slot casts", () => {
    const w = setup(); const word = w.words.live.find(w => w.kind === "slot")!;
    emit(w, { type: "word-progress", seat: 0, word: word.index, typed: 0, result: "back", letter: -1 });
    emit(w, { type: "cast", state: "resolved", seat: 0, slot: "seal", actionId: 1, wordId: "x", origin: w.heroes![0]! });
    ticks(w, 60, false); expect(w.stillMind![0]!.layers).toBe(0);
  });
  it.each([
    ["balanced", [1000, 900, 800, 700]], ["challenge", [1000, 750, 550, 400]],
    ["relax", [1000, 900, 800, 700]], ["learn", [1000, 900, 800, 700]],
  ] as const)("reduces damage by the %s table at every layer", (preset, expected) => {
    const w = setup(preset);
    for (let layers = 0; layers <= 3; layers++) {
      w.stillMind![0]!.layers = layers;
      expect(survivalDamageTaken(w, 0, 1000)).toBe(expected[layers]);
    }
  });
  it.each([["balanced", 350, 912], ["challenge", 250, 937]] as const)("multiplies wardHalves and caps at 750 per mille for %s", (preset, damage, hp) => {
    const w = setup(preset); w.stillMind![0]!.layers = 3;
    expect(survivalDamageTaken(w, 0, 1000, w.tick, true)).toBe(damage);
    const local = createLocal(0, stage, w.gPm, "survival");
    local.x = w.heroes![0]!.x; local.z = w.heroes![0]!.z;
    local.hp = local.hpMax = 1000;
    w.wards.list.push({ id: 1, seat: 0, originU: { x: local.x, z: local.z }, radiusU: mmToU(3000), charges: 4, untilTick: 500 } as typeof w.wards.list[number]);
    strikePlayer(local, w, [{ type: "telegraph", stage: "strike", id: 1, def: "vuong-thiet-boi-xung", strikeTick: w.tick, shape: "circle", x: local.x / 60000, z: local.z / 60000, toX: local.x / 60000, toZ: local.z / 60000, reachM: 10, widthM: 20, tick: w.tick } as Parameters<typeof strikePlayer>[2][number]]);
    expect(local.hp).toBe(hp); // 25% max HP × remaining damage, half-up.
  });
  it("reads the strike tick's layers even after the next tick changes them", () => {
    const w = setup(); ticks(w, 240); const strikeTick = w.tick - 1;
    w.heroes![0]!.x += mmToU(1501); ticks(w, 1);
    expect(w.stillMind![0]!.layers).toBe(0);
    expect(survivalDamageTaken(w, 0, 1000, strikeTick)).toBe(700);
    expect(survivalDamageTaken(w, 0, 1000, w.tick - 1)).toBe(1000);
  });
  it("leaves a fully blocked ward strike fully blocked", () => {
    const w = setup(); w.stillMind![0]!.layers = 3;
    const local = createLocal(0, stage, w.gPm, "survival"); local.hp = local.hpMax = 1000;
    w.wards.list.push({ id: 1, seat: 0, originU: { x: local.x, z: local.z }, radiusU: mmToU(3000), charges: 4, untilTick: 500 } as typeof w.wards.list[number]);
    strikePlayer(local, w, [{ type: "telegraph", stage: "strike", id: 1, def: "nham-vien-throw-heart", strikeTick: w.tick, shape: "circle", x: local.x / 60000, z: local.z / 60000, toX: local.x / 60000, toZ: local.z / 60000, reachM: 10, widthM: 20, tick: w.tick } as Parameters<typeof strikePlayer>[2][number]]);
    expect(local.hp).toBe(1000); expect(local.outbox.some(c => c.type === "ward-use")).toBe(true);
  });
  it("keeps layers when hit; clears only after 18+30 moving ticks", () => {
    const w = setup(); ticks(w, 240); const s = w.stillMind![0]!;
    const local = createLocal(0, stage, w.gPm, "survival"); damagePlayer(local, 100, w, w.tick - 1);
    expect(s.layers).toBe(3);
    ticks(w, 18, true, 1); expect(s.layers).toBe(3);
    ticks(w, 29, true, 1); expect(s.layers).toBe(3);
    ticks(w, 1, true, 1); expect(s.layers).toBe(0);
    expect(w.events.drain().some(e => e.type === "still-mind" && e.stage === "lost")).toBe(true);
  });
  it("lets a brief step stop within grace, and uses >=1 mm as movement", () => {
    const w = setup(); ticks(w, 240); ticks(w, 25, true, 1); ticks(w, 30);
    expect(w.stillMind![0]!.layers).toBe(3); expect(w.stillMind![0]!.moveTicks).toBe(0);
  });
  it("clears instantly on a >1500 mm jump or radiant-step cast", () => {
    const w = setup(); ticks(w, 240); ticks(w, 1, true, 1501); expect(w.stillMind![0]!.layers).toBe(0);
    ticks(w, 240);
    emit(w, { type: "talisman-cast", seat: 0, talisman: "radiant-step", grade: "adept", damagePm: 1000, sizePm: 1000 });
    expect(w.stillMind![0]!.layers).toBe(0);
  });
  it("pushes 1500 mm within 2500 mm every 360 balanced ticks after layer 3", () => {
    const w = setup(); ticks(w, 240); const h = w.heroes![0]!;
    const b = allocBeast(w); b.x = h.x + mmToU(1000); b.z = h.z;
    const outside = allocBeast(w); outside.x = h.x - mmToU(2501); outside.z = h.z;
    const initial = b.x, far = outside.x;
    ticks(w, 359); expect(b.x).toBe(initial);
    ticks(w, 1); expect(b.x).toBe(initial + mmToU(1500)); expect(outside.x).toBe(far);
    ticks(w, 360); expect(b.x).toBe(initial + mmToU(3000));
    expect(w.events.drain().filter(e => e.type === "still-mind" && e.stage === "pulse")).toHaveLength(2);
  });
  it.each([undefined, "slots"] as const)("does not add state to legacy skillMode %s", skillMode => {
    for (const mode of ["heart", "survival"] as const) {
      const header = testHeader({ mode, skillMode, deck: coldDeck(), newWordAllowance: 8 });
      const w = createWorld(stage, header.seed, header), l = createLocal(0, stage, w.gPm, mode);
      for (let tick = 0; tick < 600; tick++) stepMatch(w, l, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], tick === 0 ? [{ type: "start" }] : []);
      expect(w.stillMind).toBeUndefined();
      expect(hashWorldHex(w)).toBe(mode === "heart" ? "8ec23f68" : "95fb5a3e");
    }
  });
  it("hashes state and rebuilds identical live/runLog/bot results", () => {
    const w = setup(); const before = hashWorldHex(w); w.stillMind![0]!.layers++;
    expect(hashWorldHex(w)).not.toBe(before);
    const h = testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck() });
    const live = createWorld(stage, h.seed, h), local = createLocal(0, stage, live.gPm, "survival"), log: ReplayEntry[] = [];
    for (let t = 0; t < 600; t++) stepMatch(live, local, [], t === 0 ? [{ type: "start" }] : [], log);
    const replay = runLog(h, log, live.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(live)); expect(hashLocalHex(replay.local)).toBe(hashLocalHex(local));
    const r = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true });
    expect(rebuildSurvival(r)).toEqual(r.checkpoints.at(-1));
    const rebuilt = runLog(r.header, r.log!, r.simulatedTicks);
    expect(hashWorldHex(rebuilt.world)).toBe(r.checkpoints.at(-1)!.world);
    expect(hashLocalHex(rebuilt.local)).toBe(r.localHashes![0]);
  }, 20000);
  it("pins both 622 tables and unchanged stacking, movement, push and cap", () => {
    expect(TALISMAN_RULES.stillMind).toEqual({
      reductionPm: { balanced: [0, 100, 200, 300], challenge: [0, 250, 450, 600] },
      firstTicks: 60, layerTicks: 90, typingTicks: 90, moveTicks: 18, graceTicks: 30,
      pulseTicks: { balanced: 360, challenge: 240 }, pushRadiusMm: 2500, pushMm: 1500,
      dashJumpMm: 1500, dashTicks: 18, combinedReductionCapPm: 750,
    });
  });
  it.each(["balanced", "challenge", "relax", "learn"] as const)("selects %s push cadence for the first and following pulses", preset => {
    const rules = TALISMAN_RULES.stillMind.pulseTicks as unknown as { balanced: number; challenge: number };
    const previous = rules.balanced;
    rules.balanced = 300; // Distinguish both tables even when the shipped intervals match.
    try {
      const w = setup(preset), interval = preset === "challenge" ? 240 : 300;
      ticks(w, 240);
      expect(w.stillMind![0]!.pulseTick).toBe(w.tick - 1 + interval);
      ticks(w, interval - 1);
      expect(w.events.drain().filter(e => e.type === "still-mind" && e.stage === "pulse")).toHaveLength(0);
      ticks(w, 1);
      expect(w.events.drain().filter(e => e.type === "still-mind" && e.stage === "pulse")).toHaveLength(1);
      expect(w.stillMind![0]!.pulseTick).toBe(w.tick - 1 + interval);
      ticks(w, interval);
      expect(w.events.drain().filter(e => e.type === "still-mind" && e.stage === "pulse")).toHaveLength(1);
    } finally { rules.balanced = previous; }
  });
  it("reproduces every checkpoint and deterministic result byte of the xa52 challenge match", () => {
    const options = { seed: 1, preset: "challenge", bot: "standard", policy: "stand", skillMode: "talisman" } as const;
    expect(options).toEqual(baseline.options);
    const { header, timing, ...result } = runSurvival(options);
    const { rulesHash, ...legacyHeader } = baseline.header;
    const { rulesHash: currentRulesHash, ...currentHeader } = header;
    expect(currentHeader).toEqual(legacyHeader);
    expect(currentRulesHash).toBe(rulesHash); // xa90 changes the rules digest and Swordfall targets; compare the regenerated full match.
    expect(result.checkpoints).toEqual(baseline.result.checkpoints);
    expect(JSON.stringify(result)).toBe(JSON.stringify(baseline.result));
    expect(createHash("sha256").update(JSON.stringify(result)).digest("hex")).toBe(baseline.resultSha256);
  });
});
