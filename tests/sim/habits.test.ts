import { describe, expect, it } from "vitest";
import { optionsFromUrl } from "../../src/app/app";
import { HABITS, type Habit } from "../../src/content/data/habits";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { LiveWord, SlotId, World } from "../../src/content/types";
import { createLocal, stepLocal } from "../../src/local";
import { effectiveSpeedPm } from "../../src/sim/beasts";
import { OPEN_ARENA } from "../../src/content/open-arena";
import { SURVIVAL } from "../../src/content/rules";
import { beastDamage, stepBeastAttacks } from "../../src/sim/pressure";
import { mmToU } from "../../src/sim/fixed";
import { hashWorld, hashLocal, hex32 } from "../../src/sim/hash";
import { habitWord, stepHabits } from "../../src/sim/habits";
import { spawnBeast } from "../../src/sim/spawn";
import { BELL_WALL } from "../../src/content/data/heaven-bell";
import { castOf } from "./combat-fixture";
import { applyCommand, createWorld } from "../../src/sim/world";
import { rebuildSurvival, runSurvival, survivalHeader } from "../../scripts/balance/survival-bot";
import { response } from "../../scripts/balance/xd06";

const base = { seed: 61000, preset: "balanced", bot: "standard", policy: "mobile", arena: "open",
  skills: DEFAULT_SKILLS, iceRain: "lotus" } as const;
const word = (slot: SlotId) => ({ kind: "slot", slot } as LiveWord);
const tells = (w: World) => w.events.drain().filter(e => e.type === "habit-tell");

function setup(rule: Habit, foes?: 2, edge?: "left" | "bottom") {
  const h = survivalHeader({ ...base, habits: 1, habitOnly: rule, foes });
  const w = createWorld(stage, h.seed, h);
  w.phase = "wave";
  w.waves.index = 1;
  const hero = w.heroes![0]!;
  if (edge === "left") hero.x = mmToU(OPEN_ARENA.play.inset[0].xMm);
  if (edge === "bottom") hero.z = mmToU(OPEN_ARENA.play.inset[2].zMm);
  const add = () => spawnBeast(w, HABITS.rules[rule].species, "A", {
    wave: w.waves.index, cluster: 3, x: hero.x, z: hero.z - mmToU(12000),
  });
  const b = add();
  const other = rule === "relay" ? add() : undefined;
  if (rule === "devour") habitWord(w, word(2));
  stepHabits(w);
  return { w, b, other, add, hero };
}

describe("habits=1", () => {
  it("omits all fields when off, including ignored URL variants", () => {
    for (const query of ["", "?habits=1", "?mode=survival&habits=0", "?mode=survival&arena=fan&habits=1",
      "?mode=survival&skills=talisman&habits=1", "?mode=survival&path=sword&habits=1"])
      expect(optionsFromUrl(query, true)).not.toHaveProperty("habits");
    expect(optionsFromUrl("?mode=survival&habits=1", false)).not.toHaveProperty("habits");
    expect(optionsFromUrl("?mode=survival&habits=1&foes=2", true)).toMatchObject({ habits: 1, foes: 2 });
    const h = survivalHeader(base);
    expect(h.rulesHash).toBe("769ae2cb");
    expect(h).not.toHaveProperty("habits");
    expect(h).not.toHaveProperty("habitOnly");
    expect(createWorld(stage, h.seed, h)).not.toHaveProperty("habits");
    expect(survivalHeader({ ...base, habitOnly: "eye" })).toEqual(h);
  });

  it("binds both switches and the isolated rule to the replay", () => {
    const h = survivalHeader({ ...base, habits: 1 });
    const hashes = [h.rulesHash, survivalHeader(base).rulesHash, survivalHeader({ ...base, habits: 1, foes: 2 }).rulesHash,
      ...HABITS.order.map(habitOnly => survivalHeader({ ...base, habits: 1, habitOnly }).rulesHash)];
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const bad of [{ rulesHash: "bad" }, { arena: "fan" as const }, { habitOnly: "eye" as const },
      { foes: 2 as const }, { seats: [...h.seats, h.seats[0]!] }])
      expect(() => createWorld(stage, h.seed, { ...h, ...bad })).toThrow(/habits/);
  });

  for (const rule of HABITS.order) {
    it(rule + " locks a footprint, gives the player time and pays once", () => {
      for (const react of [false, true]) {
        const { w, hero, b, other } = setup(rule);
        const [t] = tells(w);
        expect(t?.stage).toBe("warn");
        expect(t!.due).toBe(HABITS.rules[rule].lead);
        const bot = response();
        bot.see(t!);
        expect(bot.steer(t!.tick + 41, hero)).toBeUndefined();
        expect(bot.steer(t!.tick + 42, hero)).toBeGreaterThan(0);
        w.tick = t!.due - 1;
        stepHabits(w);
        expect(tells(w)).toHaveLength(0);
        if (react) {
          if (rule === "relay" || rule === "eye") Object.assign(hero, t!.anchor);
          else hero.x += mmToU(4000);
        }
        w.tick++;
        const speed = other && effectiveSpeedPm(w, other);
        stepHabits(w);
        stepHabits(w);
        const events = w.events.drain();
        expect(events.filter(e => e.type === "habit-tell").map(e => e.stage)).toEqual([react ? "counter" : "strike"]);
        if (rule === "pounce") expect(b.hardUntil > w.tick).toBe(react);
        if (rule === "tunnel") {
          expect(b.z > hero.z).toBe(!react);
          expect(b.slows.length).toBe(+react);
        }
        if (rule === "eye") expect(events.some(e => e.type === "hero-strike")).toBe(!react);
        if (rule === "relay") {
          expect(effectiveSpeedPm(w, other!) > speed!).toBe(!react);
          w.tick += HABITS.rules.relay.duration;
          expect(effectiveSpeedPm(w, other!)).toBe(speed);
        }
        if (rule === "devour") expect(!!b.chargedBiteUntil).toBe(!react);
      }
    });
  }

  it("stops both displacements at a standing bell, even after wall cleanup", () => {
    for (const rule of ["tunnel", "pounce"] as const) {
      const { w, hero, b } = setup(rule);
      w.seats[0]!.loadout = { ...w.seats[0]!.loadout, skills: ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "chuong-ho-the"] };
      w.seats[0]!.chanNguyenPm = 100_000;
      w.casts.prepared[0] = castOf(w, 5);
      applyCommand(w, { type: "ultimate", seat: 0, origin: hero, aim: null });
      expect(w.skills.forge?.[0]?.bellGuard).toBe(true);
      w.tick = 180;
      stepHabits(w);
      expect(hero.z - b.z).toBeGreaterThan(mmToU(BELL_WALL.radiusMm));
      expect(tells(w).map(t => t.stage)).toEqual(["warn", "counter"]);
    }
  });

  it("turns the relay inward and never tunnels through the back edge", () => {
    const relay = setup("relay", undefined, "left");
    const [warn] = tells(relay.w);
    expect(warn!.anchor.x).toBe(relay.hero.x + mmToU(HABITS.rules.relay.offsetMm));
    expect(warn!.anchor.z).toBe(relay.hero.z);
    const bot = response();
    bot.see(warn!);
    expect(bot.steer(warn!.tick + 42, relay.hero)).toBe(8);
    const tunnel = setup("tunnel", undefined, "bottom");
    tunnel.w.tick = tunnel.w.habits!.active!.due;
    stepHabits(tunnel.w);
    expect(tells(tunnel.w).map(t => t.stage)).toEqual(["warn", "strike"]);
    expect(tunnel.b.z).toBe(tunnel.hero.z);
  });

  it("forgets the last slot at the wave boundary and waits for a new completion", () => {
    const { w, add } = setup("devour");
    const due = w.habits!.active!.due;
    w.phase = "break";
    stepHabits(w);
    expect(w.habits!.last).toBeNull();
    expect(tells(w).map(t => t.stage)).toEqual(["warn", "cancel"]);
    w.phase = "wave";
    w.waves.index++;
    add();
    w.tick = due + HABITS.gapTicks;
    stepHabits(w);
    expect(tells(w)).toHaveLength(0);
    habitWord(w, word(3));
    w.tick += HABITS.scanTicks;
    stepHabits(w);
    expect(tells(w)).toMatchObject([{ stage: "warn", slot: 3 }]);
  });

  it("keeps the advertised borders inclusive at integer precision", () => {
    for (const rule of HABITS.order) {
      const def = HABITS.rules[rule];
      const edge = mmToU("widthMm" in def ? def.widthMm : def.radiusMm);
      for (const delta of [0, 1]) {
        const { w, hero } = setup(rule);
        const mark = w.habits!.active!;
        hero.x = mark.anchor.x + edge + delta;
        hero.z = mark.anchor.z;
        w.tick = mark.due;
        stepHabits(w);
        const safe = rule === "eye" || rule === "relay" ? delta === 0 : delta === 1;
        expect(tells(w).map(t => t.stage)).toEqual(["warn", safe ? "counter" : "strike"]);
      }
    }
    for (const delta of [0, 1]) {
      const { w, hero } = setup("eye");
      const mark = w.habits!.active!;
      hero.x = mark.anchor.x + mmToU(HABITS.rules.eye.outerMm) + delta;
      hero.z = mark.anchor.z;
      w.tick = mark.due;
      stepHabits(w);
      expect(tells(w).at(-1)?.stage).toBe(delta ? "counter" : "strike");
    }
  });

  it("keeps the full gap after interruption and spends the original beast's warning", () => {
    const { w, b, add } = setup("pounce");
    const due = w.habits!.active!.due;
    b.hardUntil = 10;
    w.tick = 1;
    stepHabits(w);
    expect(tells(w).map(t => t.stage)).toEqual(["warn", "cancel"]);
    const next = add();
    for (w.tick = 2; w.tick < due + HABITS.gapTicks; w.tick++) stepHabits(w);
    expect(tells(w)).toHaveLength(0);
    stepHabits(w);
    expect(tells(w).map(t => t.beast.serial)).toEqual([next.serial]);
  });

  it("pays recovery once, never past max health or on cancellation, damage or defeat", () => {
    for (const rule of HABITS.order) {
      for (const outcome of ["cancel", "strike", "counter", "cap", "down"] as const) {
        const { w, hero, b } = setup(rule);
        const local = createLocal(0, w.stage, w.gPm, "survival");
        local.hp = outcome === "down" ? 0 : outcome === "cap" ? local.hpMax - 1 : 500;
        local.down = outcome === "down";
        w.tick = w.habits!.active!.due;
        if (outcome === "cancel") b.hardUntil = w.tick + 1;
        else if (outcome !== "strike") {
          if (rule === "relay" || rule === "eye") Object.assign(hero, w.habits!.active!.anchor);
          else hero.x += mmToU(4000);
        }
        stepHabits(w);
        w.events.endTick?.();
        w.tick++;
        stepLocal(local, w, []);
        if (outcome === "strike") expect(local.hp).toBeLessThanOrEqual(500);
        else expect(local.hp).toBe(outcome === "down" ? 0 : outcome === "cap" ? local.hpMax :
          outcome === "cancel" ? 500 : 500 + HABITS.rules[rule].recoverPm);
        const paid = local.hp;
        stepLocal(local, w, []);
        expect(local.hp).toBe(paid);
      }
    }
  });

  it("waits for the clear signal before returning and yields to a normal dodge", () => {
    const { w, hero } = setup("tunnel");
    const [warn] = tells(w);
    const bot = response();
    bot.see(warn!);
    const first = bot.steer(42, hero);
    expect([4, 8]).toContain(first);
    hero.x += mmToU(first === 4 ? -4000 : 4000);
    expect(bot.steer(90, hero)).toBe(0);
    w.tick = warn!.due;
    stepHabits(w);
    bot.see(tells(w)[0]!);
    expect(bot.steer(w.tick + 41, hero)).toBeUndefined();
    expect(bot.steer(w.tick + 42, hero)).toBe(first === 4 ? 8 : 4);
    expect(bot.steer(w.tick + 43, hero, 2)).toBe(2);
    expect(bot.steer(w.tick + 48, hero)).toBeUndefined();
  });

  it("accepts a different slot through the last tick, with no need to abandon a word", () => {
    const { w, b } = setup("devour");
    const [t] = tells(w);
    const policy = response();
    policy.see(t!);
    const a = { ...word(2), text: "fall", typed: 0 };
    const c = { ...word(3), text: "sky", state: "ready", kitSlot: 1 } as LiveWord;
    expect(policy.choose(41, [c], a)).toBe(a);
    expect(policy.choose(42, [c], a)).toBe(c);
    const started = { ...a, typed: 1 };
    expect(policy.choose(42, [c], started)).toBe(started);
    w.tick = t!.due;
    habitWord(w, a);
    expect(tells(w)).toHaveLength(0);
    habitWord(w, c);
    expect(tells(w)[0]?.stage).toBe("counter");
    expect(b.hardUntil).toBe(w.tick + HABITS.rules.devour.stagger);
  });

  it("charges only the first bite within five seconds, even if a word arrives late", () => {
    for (const late of [false, true]) {
      const { w, b } = setup("devour");
      w.tick = w.habits!.active!.due;
      stepHabits(w);
      w.tick++;
      habitWord(w, word(3));
      expect(tells(w).map(t => t.stage)).toEqual(["warn", "strike"]);
      if (late) w.tick = b.chargedBiteUntil!;
      b.mode = "bite";
      w.survival!.slots[0]![0] = b.serial;
      for (let i = 0; i < 2; i++) {
        w.survival!.biteAt[0]![0] = w.tick;
        stepBeastAttacks(w);
        const hits = w.events.drain().filter(e => e.type === "hero-strike");
        const bonus = !late && !i ? HABITS.rules.devour.biteBonus : 0;
        expect(hits.map(h => h.hp)).toEqual([beastDamage(w, SURVIVAL.beasts.phongLang.biteHp + bonus)]);
        w.tick += 120;
      }
    }
  });

  it("never retargets an active mark, and cancels on control without another warning", () => {
    const { w, b, hero, add } = setup("pounce");
    const saved = { ...w.habits!.active!.anchor };
    hero.x += mmToU(5000);
    w.tick++;
    stepHabits(w);
    expect(w.habits!.active!.anchor).toEqual(saved);
    b.hardUntil = w.tick + 10;
    add();
    stepHabits(w);
    w.tick = HABITS.scanTicks;
    stepHabits(w);
    expect(tells(w).map(t => t.stage)).toEqual(["warn","cancel"]);
  });

  it("does not replace nest, reuse a dead partner, or resolve a warning during rest", () => {
    const { w, b, add } = setup("tunnel", 2);
    expect(b.foeTells?.[0]?.rule).toBe("nest");
    expect(tells(w)).toHaveLength(0);
    add();
    stepHabits(w);
    expect(tells(w)[0]?.stage).toBe("warn");
    w.phase = "break";
    stepHabits(w);
    expect(tells(w)[0]?.stage).toBe("cancel");
    const relay = setup("relay");
    relay.other!.alive = false;
    relay.w.beasts.free.push(relay.other!.slot);
    const replacement = relay.add();
    expect(replacement.slot).toBe(relay.other!.slot);
    relay.w.tick = relay.w.habits!.active!.due;
    stepHabits(relay.w);
    expect(tells(relay.w).map(t => t.stage)).toEqual(["warn","cancel"]);
    expect(relay.w.habits?.sprint).toBeUndefined();
  });

  for (const foes of [undefined, 2] as const) it("replays a full match with foes=" + (foes ?? 0), () => {
    const bot = response();
    const original: string[] = [];
    const run = runSurvival({ ...base, habits: 1, foes, recordLog: true, habitSteer: bot.steer,
      selectWord: (w, current) => bot.choose(w.tick, w.words.live, current) }, w => {
      for (const e of w.events.lastTick()) {
        if (e.type === "habit-tell") bot.see(e);
        if (e.type === "habit-tell" || e.type === "foe-tell") original.push(JSON.stringify(e));
      }
      return false;
    });
    expect(run.outcome).not.toBe("timeout");
    const seen = new Set<string>();
    const replayed: string[] = [];
    const rebuilt: typeof run.checkpoints = [];
    expect(rebuildSurvival(JSON.parse(JSON.stringify(run)), (w, local) => {
      for (const e of w.events.lastTick()) {
        if (e.type === "habit-tell" && e.stage === "warn") seen.add(e.rule);
        if (e.type === "habit-tell" || e.type === "foe-tell") replayed.push(JSON.stringify(e));
      }
      if (w.tick % 600 === 0 || w.tick === run.simulatedTicks)
        rebuilt.push({ tick: w.tick, world: hex32(hashWorld(w)), local: hex32(hashLocal(local)) });
    })).toEqual(run.checkpoints.at(-1));
    expect(rebuilt).toEqual(run.checkpoints);
    expect(replayed).toEqual(original);
    expect([...seen].sort()).toEqual([...HABITS.order].sort());
  }, 60000);
});
