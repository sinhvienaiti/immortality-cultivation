/** T4: integer grading and the shared closing-tick protocol. */
import { describe, expect, it } from "vitest";
import { createMatchRunner, officialCheck, rebuild, replayCheck } from "../../src/app/match";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { GRADES, TALISMANS, TRIALS } from "../../src/content/data/talismans";
import { SCHOOL_KIEM, kiemSkill } from "../../src/content/data/school-kiem";
import { SURVIVAL, TALISMAN_RULES } from "../../src/content/rules";
import type { Cast, EventOf, GradeId, TalismanId } from "../../src/content/types";
import { createLocal, drainLocalCommands, stepLocal } from "../../src/local/index";
import { damagePlayer, strikePlayer } from "../../src/local/zones";
import { mmToU, mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { acceptTrialResult, gradeTrial, isClosingTick } from "../../src/sim/realm";
import { wHpOf } from "../../src/sim/combat";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { primeGradedArea } from "../../src/sim/targeting";
import { onTalismanWord } from "../../src/sim/talismans";
import { applyCommand, createWorld, runLog, step, stepMatch } from "../../src/sim/world";
import { liveWords, stepWords } from "../../src/sim/words";
import { queue, result, setup } from "./realm-fixture";
import { survivalHeader } from "../../scripts/balance/survival-bot";

describe("T4 gradeTrial", () => {
  it.each<[number, number, GradeId]>([
    [9800, 11500, "heaven-sent"], [9799, 11500, "mastery"], [9800, 11499, "mastery"],
    [9500, 9500, "mastery"], [9499, 9500, "adept"], [9500, 9499, "adept"],
    [9000, 7500, "adept"], [8999, 7500, "novice"], [9000, 7499, "novice"], [0, 0, "novice"],
  ])("%i / %i → %s", (accBps, speedBps, grade) => {
    expect(gradeTrial([result(1, 0, { accBps, speedBps })], { kind: "scripture", tier: "mortal" }).grade).toBe(grade);
  });
  it("question errors only restrict the three question kinds", () => {
    for (const kind of ["question", "mend", "truth", "scripture"] as const) {
      expect(gradeTrial([result(1, 0, { questionErrors: 1 })], { kind, tier: "spirit" }).grade).toBe(kind === "scripture" ? "heaven-sent" : "mastery");
    }
  });
  it("uses integer team means and a strictly greater than half failure share", () => {
    expect(gradeTrial([result(1, 0, { accBps: 9799 }), result(1, 1)], { kind: "scripture", tier: "mortal" })).toMatchObject({ accBps: 9799, speedBps: 11500, grade: "mastery" });
    expect(gradeTrial([result(1, 0, { quit: true }), result(1, 1)], { kind: "scripture", tier: "mortal" }).grade).toBe("heaven-sent");
    expect(gradeTrial([result(1, 0, { quit: true }), result(1, 1, { timedOut: true }), result(1, 2)], { kind: "scripture", tier: "mortal" }).grade).toBe("backlash");
    expect(gradeTrial([result(1, 0, { slips: 3 }), result(1, 1)], { kind: "scripture", tier: "mortal" }).grade).toBe("backlash");
  });
  it.each(["quit", "timedOut"] as const)("solo %s is backlash", flag => {
    expect(gradeTrial([result(1, 0, { [flag]: true })], { kind: "scripture", tier: "mortal" }).grade).toBe("backlash");
  });
  it("uses every trial/tier slip boundary and every teammate's question errors", () => {
    for (const trial of Object.values(TRIALS)) for (const tier of ["mortal", "spirit", "heaven"] as const) {
      const allowed = trial.tiers[tier].slips;
      expect(gradeTrial([result(1, 0, { slips: allowed })], { kind: trial.kind, tier }).grade).toBe("heaven-sent");
      expect(gradeTrial([result(1, 0, { slips: allowed + 1 })], { kind: trial.kind, tier }).grade).toBe("backlash");
    }
    expect(gradeTrial([result(1), result(1, 1, { questionErrors: 1 })], { kind: "question", tier: "spirit" }).grade).toBe("mastery");
  });
});

describe("T4 pause protocol", () => {
  it("freezes moving beasts and pending strikes, rejects non-results in step", () => {
    const w = setup(); const uid = queue(w);
    const beast = spawnBeast(w, "phong-lang", "A", { wave: 1, x: mmToU(7000), z: 0 });
    resolveCast(w, castFor("cloudpiercer")); expect(w.skills.strikes.length).toBeGreaterThan(0);
    beast.hp = beast.hpMax = 10000; step(w);
    const before = hashWorldHex(w); const x = beast.x;
    for (let i = 0; i < 5; i += 1) step(w, [{ type: "release", seat: 0 }]);
    expect(beast.x).toBe(x); expect(hashWorldHex(w)).toBe(before);
    step(w, [result(uid)]); expect(w.tick).toBe(2);
  });
  it("defers opening to the end of T, freezes local and world at T+1, then closes in commands", () => {
    const w = setup(2); const uid = queue(w);
    expect(w.talismans!.realm).toBeUndefined(); expect(w.talismans!.pendingOpens).toHaveLength(1);
    step(w); expect(w.tick).toBe(1); expect(w.talismans!.realm).toMatchObject({ openTick: 0, waitingSeats: [0, 1], kind: "scripture" });
    const local = createLocal(0, stage, w.gPm, "survival");
    const before = [hashWorldHex(w), hashLocalHex(local)];
    stepLocal(local, w, [{ type: "arrows", mask: 8 }]); stepMatch(w, local, [], []); step(w);
    expect([hashWorldHex(w), hashLocalHex(local)]).toEqual(before);
    expect(acceptTrialResult(w.talismans!.realm, [result(uid)], result(uid))).toBe(false);
    expect(isClosingTick(w, [result(uid), result(uid, 1)])).toBe(true);
    stepMatch(w, local, [], [result(uid), result(uid, 1)]);
    expect(w.tick).toBe(2); expect(w.talismans!.realm).toBeUndefined();
    expect(w.talismans!.realmCooldownUntil).toBe(1 + TALISMAN_RULES.cooldown.realmMs * 60 / 1000);
    expect(w.talismans!.invulnUntilTick).toEqual([37, 37]);
    expect(hashedFloats(w, HASH_SKIP, "world")).toEqual([]);
  });
  it("holds live results, rejects duplicate seats and keys without stepping local or logging", () => {
    const w = setup(2); const runner = createMatchRunner(w.header);
    runner.world.phase = "wave"; runner.world.heroes!.forEach(h => Object.assign(h, { x: 0, z: 0 })); stepWords(runner.world);
    const uid = queue(runner.world); runner.tick();
    const before = runner.hashes(); const n = runner.log.length; const tail = runner.tail.length;
    expect(runner.paused).toBe(true);
    expect(runner.send(result(uid))).toBe(true); expect(runner.send(result(uid))).toBe(false);
    expect(runner.send({ type: "key", seat: 0, letter: 0, ms: 0, origin: { x: 0, z: 0 }, aim: null })).toBe(false);
    runner.tick(); runner.stepLocalNow();
    expect(runner.hashes()).toEqual(before); expect(runner.log.length).toBe(n + 1); expect(runner.tail.length).toBe(tail);
    expect(runner.send(result(uid, 1))).toBe(true); expect(runner.paused).toBe(false);
    runner.stepLocalNow(); expect(runner.hashes()).toEqual(before); runner.tick();
    expect(runner.world.tick).toBe(2); expect(runner.world.talismans!.realm).toBeUndefined();
  });
  it("backlash seals, slows every human for 90 ticks, casts nothing; quick uses 720 ticks", () => {
    const w = setup(2); const uid = queue(w, "sword-ward"); step(w);
    step(w, [result(uid, 0, { quit: true }), result(uid, 1, { quit: true })]);
    expect(w.talismans!.pouch[0]![0]).toMatchObject({ sealed: true, backlashes: 1 });
    expect(w.talismans!.slowUntilTick).toBe(91); expect(w.talismans!.quickCooldownUntil).toBe(721);
    expect(w.events.drain().some(e => e.type === "talisman-cast")).toBe(false);
  });
  it("rejects external open, ignores new commands in slots", () => {
    const w = setup(); const uid = queue(w); applyCommand(w, { type: "talisman-open", seat: 0, uid });
    expect(w.talismans!.realm).toBeUndefined();
    expect(w.events.drain().some(e => e.type === "rejected" && e.command === "talisman-open")).toBe(true);
  });
  it("validates each result and excludes down humans and bots", () => {
    const w = setup(3); w.seats[1]!.downUntil = 100; Object.assign(w.seats[2]!, { human: false });
    const uid = queue(w); step(w); const realm = w.talismans!.realm!;
    expect(realm.waitingSeats).toEqual([0]);
    for (const bad of [result(uid + 1), result(uid, 1), result(uid, 2), result(uid, 0, { accBps: 9800.5 }), result(uid, 0, { keysDigest: "x" }), result(uid, 0, { speedBps: -1 })]) expect(acceptTrialResult(realm, [], bad)).toBe(false);
    expect(acceptTrialResult(undefined, [], result(uid))).toBe(false);
    expect(acceptTrialResult(realm, [], { ...result(uid), grade: "heaven-sent" } as ReturnType<typeof result>)).toBe(false);
    step(w, [result(uid)]); expect(w.talismans!.invulnUntilTick).toEqual([37, 37, 0]);
  });
  it("bot-only resolves Adept immediately and never divides by zero", () => {
    const w = setup(); Object.assign(w.seats[0]!, { human: false }); queue(w, "sword-ward"); step(w);
    expect(w.talismans!.realm).toBeUndefined(); expect(w.wards.list).toEqual([]); expect(w.talismans!.slotState[0]![2]!.grades).toEqual(["adept"]);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "realm-close", grade: "adept" }));
  });
  it("queues simultaneous completions in seat order; a same-clock loser dims", () => {
    const w = setup(2); const b = queue(w, "cloudpiercer", 1); const a = queue(w, "cloudpiercer", 0);
    step(w); expect(w.talismans!.realm!.uid).toBe(a); expect(w.talismans!.pendingOpens.map(p => p.uid)).toEqual([b]);
    step(w, [result(a), result(a, 1)]);
    expect(w.talismans!.realm).toBeUndefined(); expect(w.talismans!.pendingOpens).toEqual([]);
    expect(w.talismans!.pouch[1]![0]!.readyPending).toBe(false);
    expect(w.words.live[w.talismans!.pouch[1]![0]!.wordIndex]!.state).toBe("dim");
  });
  it("hashes pending opens, realm, invulnerability and slow", () => {
    const w = setup(); const before = hashWorldHex(w); queue(w); expect(hashWorldHex(w)).not.toBe(before);
    step(w); const opened = hashWorldHex(w); w.talismans!.realm!.results[0] = result(w.talismans!.realm!.uid);
    expect(hashWorldHex(w)).not.toBe(opened); delete w.talismans!.realm;
    const a = hashWorldHex(w); w.talismans!.invulnUntilTick = [42]; const b = hashWorldHex(w); expect(b).not.toBe(a);
    w.talismans!.slowUntilTick = 90; expect(hashWorldHex(w)).not.toBe(b);
  });
  it("does not open during a card offer; a different team clock can open after close", () => {
    const w = setup(2); const a = queue(w); const b = queue(w, "sword-ward", 1);
    step(w); expect(w.talismans!.realm!.uid).toBe(a);
    step(w, [result(a), result(a, 1)]); expect(w.talismans!.realm!.uid).toBe(b);
    expect(w.talismans!.realm!.quick).toBe(true); expect(w.talismans!.realm!.kind).toBe("question");
    expect(w.talismans!.realm!.trialLimitMs).toBe(Math.min(12000, Math.floor(w.talismans!.realm!.expectedMs * 1600 / 1000)));
    const x = setup(); const uid = queue(x);
    Object.assign(x, { cardOffer: { pick: 0, ids: [], words: {}, renewsThisBreak: 0 } });
    step(x); expect(x.talismans!.realm).toBeUndefined();
    expect(x.talismans!.pouch[0]!.find(p => p.uid === uid)!.readyPending).toBe(false);
  });
  it("closing batches put results before generated card-shield in both live and stepMatch", () => {
    const runner = createMatchRunner(setup(2).header);
    const w = runner.world; w.phase = "wave"; w.heroes!.forEach(h => Object.assign(h, { x: 0, z: 0 })); stepWords(w);
    const uid = queue(w); runner.tick();
    const other = setup(2); const otherUid = queue(other); const local = createLocal(0, stage, other.gPm, "survival");
    stepMatch(other, local, [], []);
    for (const [world, state] of [[w, runner.local], [other, local]] as const) {
      world.cards!.owned.push("eternal-flow"); state.shield = 20; state.shieldUntil = 100;
    }
    runner.send(result(uid)); runner.send(result(uid, 1)); runner.tick();
    const fed = stepMatch(other, local, [], [result(otherUid), result(otherUid, 1)]);
    expect(fed.slice(0, 3).map(c => c.type)).toEqual(["trial-result", "trial-result", "card-shield"]);
    expect(runner.log.filter(e => e.tick === 1 && "command" in e).map(e => "command" in e ? e.command.type : "").slice(0, 3)).toEqual(["trial-result", "trial-result", "card-shield"]);
    expect([hashWorldHex(other), hashLocalHex(local)]).toEqual([runner.hashes().world, runner.hashes().local]);
  });
});

function castFor(id: TalismanId, grade: GradeId = "heaven-sent"): Cast {
  const def = SCHOOL_KIEM.find(d => d.id === TALISMANS[id].skillId)!;
  return { seat: 0, slot: def.slot as Cast["slot"], actionId: 100, wordId: "", tick: 0, channel: "typing", quality: "good", origin: { x: 0, z: 0 }, aim: { x: mmToU(5000), z: 0 }, state: "resolved", heldUntil: -1, target: null, node: null,
    talisman: id, gradeDamagePm: GRADES[grade].damagePm, gradeSizePm: GRADES[grade].sizePm };
}

describe("T4 graded cast and aftermath", () => {
  it.each(["novice", "adept", "mastery", "heaven-sent"] as const)("Sword Ward uses %s charges regardless of loadout", grade => {
    const w = setup(); w.seats[0]!.loadout = { guard: "dash", tamPhap: "kiem-tam" };
    expect(resolveCast(w, castFor("sword-ward", grade))).toBe(true);
    expect(w.wards.list[0]!.charges).toBe(TALISMAN_RULES.guard.swordWardBlocks[grade]);
    expect(w.skills.seats[0]!.cooldownUntil).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("scales line length/width and damage and retains the same grade through contact", () => {
    const w = setup(); resolveCast(w, castFor("cloudpiercer"));
    const strike = w.skills.strikes[0]!;
    const effect = kiemSkill(2).effect; if (effect.kind !== "line") throw new Error("line");
    expect(strike.to.x).toBe(mmToU(18200));
    expect(strike.amount).toBe(mulDiv(mulDiv(wHpOf(w, effect.w100), SURVIVAL.skillDamagePm.slot2, 1000), 1500, 1000));
    const beast = spawnBeast(w, "phong-lang", "A", { wave: 1, x: mmToU(16000), z: mmToU(750) }); beast.hp = beast.hpMax = 10000;
    w.tick = strike.tick; stepSkills(w); expect(beast.hp).toBeLessThan(10000);
  });
  it("scales Swordfall radius, beat damage and the talisman 20W cap", () => {
    const w = setup(); resolveCast(w, castFor("swordfall-formation")); w.tick = 12; stepSkills(w);
    const zone = w.skills.zones[0]!;
    expect(zone.radiusU).toBe(mmToU(13650));
    expect(zone.cap).toBe(mulDiv(mulDiv(wHpOf(w, 2000), SURVIVAL.skillDamagePm.slot4, 1000), 1500, 1000));
    expect(zone.beatHp).toBe(mulDiv(mulDiv(wHpOf(w, 55), SURVIVAL.skillDamagePm.slot4, 1000), 1500, 1000));
  });
  it("uses Celestial 14W total, scales every per-beast cap and radius, no energy or held cast", () => {
    const w = setup(); expect(resolveCast(w, castFor("celestial-sword-rain"))).toBe(true);
    expect(w.skills.strikes.reduce((sum, hit) => sum + hit.amount, 0)).toBe(mulDiv(wHpOf(w, 1400), 1500, 1000));
    const beast = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(5000), z: mmToU(7500) }); beast.hp = beast.hpMax = 10000;
    w.tick = 30; stepSkills(w); expect(beast.hp).toBeLessThan(10000);
    expect(w.casts.held).toEqual([]); expect(w.seats[0]!.chanNguyenPm).toBe(0);
  });
  it("scales Crescent's whole size by one factor, its damage and both caps, bypassing slot4 cooldown/loadout", () => {
    const w = setup(); w.skills.seats[0]!.cooldownUntil[4] = 9999;
    expect(resolveCast(w, castFor("crescent-barrage"))).toBe(true);
    const crescent = w.skills.crescents![0]!; const blade = crescent.blades.find(b => b.angleMdeg === 0)!;
    expect(crescent.sizePm).toBe(1300); expect(blade.widthMm).toBe(54_080);
    expect(crescent).toMatchObject({ gradeDamagePm: 1500, gradeSizePm: 1300 });
    const beast = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(7000), z: 0 }); beast.hp = beast.hpMax = 10000;
    for (w.tick = 0; w.tick < 400; w.tick += 1) stepSkills(w);
    expect(10000 - beast.hp).toBeLessThanOrEqual(mulDiv(mulDiv(wHpOf(w, 120), SURVIVAL.skillDamagePm.crescent, 1000), 1500, 1000));
    expect(10000 - beast.hp).toBeGreaterThan(0);
  });
  it("scales a swarm cluster ceiling at contact, without changing normal area hits", () => {
    const w = setup(); const beast = spawnBeast(w, "thach-thu", "A", { wave: 1, x: 0, z: 0 }); beast.cluster = 9; beast.hp = 100;
    const area = { clusters: [] as number[], left: [] as number[] }; primeGradedArea(w, area, beast, 1500);
    expect(area).toEqual({ clusters: [9], left: [90] });
  });
  it("slows human walk exactly 30%, then returns to 1000 at expiry", () => {
    const a = setup(), b = setup(); const localA = createLocal(0, stage, a.gPm, "survival"), localB = createLocal(0, stage, b.gPm, "survival");
    a.talismans!.slowUntilTick = 90;
    const x = localA.x;
    stepLocal(localA, a, [{ type: "arrows", mask: 8 }]); stepLocal(localB, b, [{ type: "arrows", mask: 8 }]);
    expect(localA.x - x).toBe(mulDiv(localB.x - x, 700, 1000));
    a.tick = b.tick = 90; const ax = localA.x, bx = localB.x; stepLocal(localA, a, []); stepLocal(localB, b, []);
    expect(localA.x - ax).toBe(localB.x - bx);
  });
  it("ignores a strike before the 36-tick deadline, then takes the same warning still in range", () => {
    const w = setup(); const local = createLocal(0, stage, w.gPm, "survival"); w.talismans!.invulnUntilTick = [36];
    const hp = local.hp; w.tick = 35; damagePlayer(local, 40, w); expect(local.hp).toBe(hp);
    w.tick = 36; damagePlayer(local, 40, w); expect(local.hp).toBe(hp - 40);
  });
  it.each(["novice", "adept", "mastery", "heaven-sent"] as const)("Radiant Step upgrades slot 2 at %s without a talisman dash", grade => {
    const w = setup(); const uid = queue(w, "radiant-step"); step(w);
    const local = createLocal(0, w.stage, w.gPm, "survival"); const before = { x: local.x, z: local.z };
    const row = GRADES[grade]; step(w, [result(uid, 0, { accBps: row.accBps, speedBps: row.speedBps })]);
    stepLocal(local, w, []);
    expect({ x: local.x, z: local.z }).toEqual(before);
    expect(w.talismans!.slotState[0]![2]!.grades).toEqual([grade]);
    expect(w.events.drain().some(e => e.type === "talisman-cast")).toBe(false);
  });
  it("a real telegraph resolving in the grace cannot hurt or knock; a later one still hits", () => {
    const w = setup(); const local = createLocal(0, stage, w.gPm, "survival");
    local.x = local.z = 0; w.talismans!.invulnUntilTick = [36];
    const event: EventOf<"telegraph"> = { type: "telegraph", stage: "strike", id: 1, def: "thiet-giap-tru-ram", shape: "line", x: 0, z: -10, toX: 0, toZ: 10, reachM: 20, widthM: 2, strikeTick: 35, answers: [], source: null, tick: 35 };
    const hp = local.hp; w.tick = 36; local.tick = 36; strikePlayer(local, w, [event]);
    expect([local.hp, local.x, local.z]).toEqual([hp, 0, 0]);
    w.tick = 37; local.tick = 37; strikePlayer(local, w, [{ ...event, id: 2, strikeTick: 36, tick: 36 }]);
    expect(local.hp).toBeLessThan(hp);
  });
});

describe("T4 real replay", () => {
  it.each([undefined, 3])("live, runLog, stepMatch and rebuild agree over two opens (longWordsCorrect=%s)", longWordsCorrect => {
    const header = survivalHeader({ seed: 2, preset: "relax", bot: "standard", policy: "stand", skillMode: "talisman", seats: 2 });
    const runner = createMatchRunner(header); runner.send({ type: "start" });
    let opened = 0;
    for (let frame = 0; frame < 14000 && opened < 2 && !runner.finished; frame += 1) {
      const w = runner.world;
      if (w.cardOffer) runner.send({ type: "card", seat: w.cardOffer.seat, pick: w.cardOffer.pick, choice: "pass" });
      if (w.talismans!.realm) {
        const uid = w.talismans!.realm!.uid; const before = runner.hashes();
        expect(runner.send(result(uid, 0, longWordsCorrect === undefined ? {} : { longWordsCorrect }))).toBe(true); expect(runner.send(result(uid, 0, longWordsCorrect === undefined ? {} : { longWordsCorrect }))).toBe(false);
        expect(runner.send({ type: "key", seat: 0, letter: 0, ms: 0, origin: { x: 0, z: 0 }, aim: null })).toBe(false);
        runner.tick(); expect(runner.hashes()).toEqual(before);
        expect(rebuild(header, runner.log, w.tick + 100, true).hashes()).toEqual(before);
        const partial = runLog(header, runner.log, w.tick + 100); expect([hashWorldHex(partial.world), hashLocalHex(partial.local)]).toEqual([before.world, before.local]);
        expect(replayCheck(runner).same).toBe(true);
        expect(officialCheck(runner)?.same ?? true).toBe(true);
        const owner = w.talismans!.realm!.ownerSeat;
        runner.send(result(uid, 1)); runner.tick(); opened += 1;
        expect(w.talismans!.pouch[owner]!.some(p => p.uid === uid)).toBe(false);
        expect(runner.drain()).toContainEqual(expect.objectContaining({ type: "talisman-consumed", seat: owner, uid }));
        expect(replayCheck(runner).same).toBe(true);
        continue;
      }
      const ground = w.talismans!.ground[0]; if (ground) runner.input({ type: "move-to", point: { x: ground.x, z: ground.z } });
      const locked = w.words.seats[0]!.locked;
      const word = locked >= 0 ? w.words.live[locked] : liveWords(w, 0).find(e => e.slot !== 1) ?? liveWords(w, 0)[0];
      if (word) runner.send({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: w.tick * 17, origin: { x: runner.local.x, z: runner.local.z }, aim: word.slot === 1 ? null : { x: 0, z: 0 } });
      // Both humans can collect drops; each types their own single-use trigger.
      const otherLock = w.words.seats[1]!.locked;
      const teammate = otherLock >= 0 ? w.words.live[otherLock] : liveWords(w, 1).find(e => e.slot !== 1) ?? liveWords(w, 1)[0];
      if (teammate) runner.send({ type: "key", seat: 1, letter: teammate.text.charCodeAt(teammate.typed) - 97, ms: w.tick * 17, origin: { x: w.heroes![1]!.x, z: w.heroes![1]!.z }, aim: teammate.slot === 1 ? null : { x: 0, z: 0 } });
      if (w.phase === "break") runner.send({ type: "continue" });
      runner.tick(); runner.drain();
    }
    expect(opened).toBe(2);
    const results = runner.log.flatMap(e => "command" in e && e.command.type === "trial-result" && e.command.seat === 0 ? [e.command] : []);
    expect(results).toHaveLength(2);
    expect(new Set(results.map(r => r.uid)).size).toBe(2);
    for (const command of results) {
      if (longWordsCorrect === undefined) expect(command).not.toHaveProperty("longWordsCorrect");
      else expect(command.longWordsCorrect).toBe(longWordsCorrect);
    }
    expect(runner.log.some(e => "command" in e && e.command.type === "talisman-open")).toBe(false);
    const replayed = runLog(header, runner.log, runner.world.tick);
    expect([hashWorldHex(replayed.world), hashLocalHex(replayed.local)]).toEqual([runner.hashes().world, runner.hashes().local]);
    const w = createWorld(stage, header.seed, header), local = createLocal(0, stage, w.gPm, "survival");
    for (let tick = 0; tick < runner.world.tick; tick += 1) {
      const rows = runner.log.filter(e => e.tick === tick);
      stepMatch(w, local, rows.flatMap(e => "local" in e ? [e.local] : []), rows.flatMap(e => "command" in e && !["auto", "down", "ward-use", "hero-hp-band", "card-shield"].includes(e.command.type) ? [e.command] : []));
    }
    expect([hashWorldHex(w), hashLocalHex(local)]).toEqual([runner.hashes().world, runner.hashes().local]);
    expect(hashedFloats(w, HASH_SKIP, "world")).toEqual([]); expect(hashedFloats(local, LOCAL_HASH_SKIP, "local")).toEqual([]);
    console.log("T4 replay", { tick: runner.world.tick, opens: opened, entries: runner.log.length, ...runner.hashes() });
    runner.stop(); expect(officialCheck(runner)?.same).toBe(true);
  }, 30000);
});
