import { countGoals } from "../../src/app/goal-counter";
import type { FrameInfo } from "../../src/app/contracts";
import { createRunCards } from "../../src/ui/run-cards";
import { TestDocument, TestNode } from "../ui/word-fx-dom";
import { CARDS } from "../../src/content/data/cards";
import { createLocal, stepLocal } from "../../src/local";
import { effectiveSpeedPm } from "../../src/sim/beasts";
import { eventHand } from "../../scripts/balance/run-event-hand";

import { quantizeOrigin } from "../../src/content/rules";
import { describe, expect, it } from "vitest";
import { runSurvival, survivalHeader } from "../../scripts/balance/survival-bot";
import { optionsFromUrl } from "../../src/app/app";
import { withRunEvents } from "../../src/app/run-event-header";
import { createInputRouter } from "../../src/app/input-router";
import { runEventHint, runEventHintKind, runEventInput } from "../../src/app/run-event-input";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { ENCOUNTERS, EVENT_RULES, eventPlan, type EncounterId } from "../../src/content/data/run-events";
import { matchRulesHash } from "../../src/content/match-rules";
import type { SimCommand, World } from "../../src/content/types";
import { createRunEvents, chooseRunEvent, eventKill, eventSpeed, inEventFog, stepRunEvents } from "../../src/sim/run-events";
import { HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { applyCommand, createWorld, runLog } from "../../src/sim/world";
import { mToU } from "../../src/sim/fixed";
import { openCardOffer } from "../../src/sim/cards";

const options = { bot: "standard", preset: "balanced", policy: "stand", arena: "open", skills: DEFAULT_SKILLS, iceRain: "lotus" } as const;
const basic = survivalHeader({ ...options, seed: 1 });
function seedFor(id: EncounterId) {
  for (let seed = 1; seed < 500; seed++) if (eventPlan(seed, [], Object.hasOwn(EVENT_RULES.targets, id)).ids[0] === id) return seed;
  throw Error("no seed for " + id);
}
function fixture(id: EncounterId) {
  const seed = seedFor(id);
  const header = survivalHeader({ ...options, seed, encounter: { previous: [], policy: "take" } });
  // Exercise marker contracts independently of the host, which cannot show them yet.
  const base = createWorld(stage, seed, header);
  const plan = eventPlan(seed, [], Object.hasOwn(EVENT_RULES.targets, id));
  const w: World = { ...base, runEvents: createRunEvents(plan) };
  w.tick = 600;
  w.phase = "wave";
  w.waves.index = plan.waves[0];
  w.waves.startedAt = 0;
  return w;
}
function accept(w: World) {
  stepRunEvents(w);
  const a = w.runEvents!.active!;
  expect(chooseRunEvent(w, { type: "run-event", id: a.id, seat: 0, choice: "accept" })).toBe(true);
  return a;
}
function merchant() {
  const w = fixture("merchant");
  w.phase = "break";
  w.phaseEndsAt = w.tick + 1200;
  w.cards!.seenWords.push(...w.header.deck.map(word => ({ seat: 0, wordId: word.wordId })));
  openCardOffer(w);
  const pick = w.cardOffer!.pick;
  stepRunEvents(w);
  expect(w.runEvents!.active).toBeNull();
  applyCommand(w, { type: "card", seat: 0, pick, choice: "renew" });
  expect(w.runEvents!.active).toBeNull();
  applyCommand(w, { type: "card", seat: 0, pick, choice: w.cardOffer!.ids[0] });
  return w;
}
describe("optional Survival encounters", () => {
  it("leaves legacy headers, rules and worlds untouched", () => {
    expect(survivalHeader({ ...options, seed: 1, spacedPractice: false }).rulesHash).toBe("960ee9d1");
    expect(basic.rulesHash).toBe("f095d2d0");
    expect(matchRulesHash(stage)).toBe("6b6e80f0");
    expect(matchRulesHash(stage, { mode: "survival" })).toBe("60619d38");
    expect(matchRulesHash(stage, { mode: "survival", arena: "open", fourSkills: true })).toBe("00d8833b");
    expect(basic).not.toHaveProperty("runEvents");
    expect(createMatchRunner(basic).world).not.toHaveProperty("runEvents");
    for (const mode of ["heart","chapter-1","daily-trial","twin-tide","king-hunt","hidden-paths","survival&skills=talisman"])
      expect(optionsFromUrl("?events=1&mode=" + mode, true).events).toBeUndefined();
    const chapter = survivalHeader({ ...options, seed: 1, battle: 1, path: "sword", encounter: { previous: [], policy: "take" } });
    expect(chapter.runEvents).toBeUndefined();
    expect(() => createMatchRunner({ ...chapter, runEvents: eventPlan(1, []) })).toThrow();
    expect(optionsFromUrl("?mode=survival", true).events).toBeUndefined();
    expect(optionsFromUrl("?events=1&mode=survival", false).events).toBeUndefined();
    expect(optionsFromUrl("?events=1&mode=survival", true).events).toBe(true);
  });
  it("stores only two ids and validates a replay without consulting storage", () => {
    let value: unknown = ["invented", "moon"];
    const store = { readJson: () => value, writeJson: (_: string, v: unknown) => { value = v; return true; } };
    const one = withRunEvents(basic, stage, store);
    const two = withRunEvents(basic, stage, store);
    expect(one.rulesHash).not.toBe(basic.rulesHash);
    expect(one.rulesHash).toBe(two.rulesHash);
    expect(one.runEvents!.previous).toEqual([]);
    expect(two.runEvents!.previous).toEqual(one.runEvents!.ids);
    expect(value).toEqual(two.runEvents!.ids);
    expect(createMatchRunner(one).world.runEvents!.plan).toEqual(one.runEvents);
    expect(() => createMatchRunner({ ...one, rulesHash: basic.rulesHash })).toThrow();
    expect(() => createMatchRunner({ ...one, runEvents: { ...one.runEvents!, waves: [1,6] } })).toThrow();
    expect(() => createMatchRunner({ ...one, mode: "heart", arena: undefined })).toThrow();
    expect(withRunEvents({ ...basic, skillMode: "talisman" }, stage, store).runEvents).toBeUndefined();
  });
  it("draws two distinct windows without repeating either id from the last run", () => {
    let previous: readonly EncounterId[] = [];
    const seen = new Set<string>();
    for (let seed = 0; seed < 500; seed++) {
      const p = eventPlan(seed, previous, true);
      expect(p).toEqual(eventPlan(seed, previous, true));
      expect(new Set([...previous, ...p.ids]).size).toBe(previous.length + 2);
      expect([2,3]).toContain(p.waves[0]);
      expect([4,5]).toContain(p.waves[1]);
      previous = p.ids;
      for (const id of p.ids) seen.add(id);
    }
    expect(seen.size).toBe(10);
  });
  it.each([0,1])("waits for the final card and buys merchant item %i through card prefixes", index => {
    const w = merchant(), a = w.runEvents!.active!, wallet = w.economy.wallets[0]!;
    const before = wallet.linhSa, end = w.phaseEndsAt;
    expect(a.stock.length).toBe(2);
    const sent: SimCommand[] = [];
    const input = runEventInput(() => w, c => { sent.push(c); applyCommand(w, c); });
    expect(input.merchant.isOpen).toBe(true);
    input.merchant.handleLetter("z");
    for (const letter of a.words[index]!) input.merchant.handleLetter(letter);
    expect(sent.length).toBe(1);
    expect(input.merchant.isOpen).toBe(false);
    applyCommand(w, sent[0]!);
    expect(wallet.linhSa).toBe(before - EVENT_RULES.merchantCost);
    expect(w.cards!.owned).toHaveLength(2);
    expect(w.cards!.owned[1]).toBe(a.stock[index]);
    expect(w.phaseEndsAt).toBe(end);
    expect(w.stats.keys).toBe(0);
  });
  it("keeps a merchant purchase atomic when funds change and releases the channel on pass", () => {
    const w = merchant(), a = w.runEvents!.active!;
    w.economy.wallets[0]!.linhSa = 0;
    const input = runEventInput(() => w, c => applyCommand(w, c));
    for (const letter of a.words[0]! + "pass") input.merchant.handleLetter(letter);
    expect(w.cards!.owned.length).toBe(1);
    expect(w.runEvents!.active).toBeNull();
  });
  it.each(["seal","echo","treasure"] as const)("routes %s exclusively after acceptance; no combat or duplicate rewards", id => {
    const w = fixture(id), state = w.runEvents!;
    state.lastWord = "silver";
    stepRunEvents(w);
    const a = state.active!;
    const input = runEventInput(() => w, c => applyCommand(w,c));
    expect(input.combat(null,"a")).toBe(false);
    state.lastWord = "stream";
    expect(input.combat("enter",null)).toBe(true);
    if (id === "echo") expect(a.words).toEqual(["stream"]);
    if (id === "seal") expect(a.words).toEqual(EVENT_RULES.groups[state.plan.group]);
    if (id === "treasure") {
      expect(a.words[0]!.length).toBeGreaterThanOrEqual(9);
      expect(w.events.drain()).toContainEqual(expect.objectContaining({ status: "start", crossing: expect.objectContaining({ species: "thach-thu" }) }));
    }
    const choice = { type: "run-event", id, seat: 0, choice: "word" } as const;
    expect(chooseRunEvent(w,{ ...choice, word: "invalid" })).toBe(false);
    for (const word of a.words) for (const c of word) expect(input.combat(null,c)).toBe(true);
    expect(state.active).toBeNull();
    expect(chooseRunEvent(w,{ ...choice, word: a.words[0] })).toBe(false);
    expect(w.stats.linhSaEarned).toBe(ENCOUNTERS[id].gold);
    expect(w.stats.words).toBe(0);
  });
  it.each(["merchant","echo"] as const)("routes %s through real bindings, including held Backspace and IME", id => {
    const w = id === "merchant" ? merchant() : fixture(id);
    if (id === "echo") {
      w.runEvents!.lastWord = "star";
      stepRunEvents(w);
    }
    const commands: SimCommand[] = [];
    const command = (c: SimCommand) => { commands.push(c); applyCommand(w,c); };
    const input = runEventInput(() => w, command);
    const win = new EventTarget();
    const router = createInputRouter(win as unknown as Window, { command, local: () => {} }, {
      seat: 0, now: () => 10, origin: () => ({x:0,z:0}), banQuyetLive: () => true,
      intercept: (event, action, letter) => input.combat(action,letter,event.repeat),
      cards: () => input.merchant,
    });
    function press(key: string, extra = {}) {
      const code = key.length === 1 ? "Key" + key.toUpperCase() : key;
      win.dispatchEvent(Object.assign(new Event("keydown"), { code, key, ...extra }));
    }
    const word = w.runEvents!.active!.words[0]!;
    if (id === "echo") press("Enter");
    press(word[0]!,{isComposing:true});
    press(word[0]!);
    press(word[1]!);
    press("Backspace");
    press("Backspace",{repeat:true});
    for (const c of word) press(c);
    router.dispose();
    expect(commands.map(c => c.type)).toEqual(id === "echo" ? ["run-event","run-event"] : ["run-event"]);
    expect(w.runEvents!.active).toBeNull();
    const notices = w.events.drain().filter(e => e.type === "run-event");
    expect(notices.at(-1)?.status).toBe("won");
    for (const e of notices) {
      expect(runEventHint(e)).toBeTruthy();
      expect(runEventHintKind(e,"minimal")).toBe(e.status === "won" ? "info" : "warn");
      expect(runEventHintKind(e,"full")).toBe("info");
    }
  });
  it.each(["merchant", "seal"] as const)("keeps the %s prompt available only while it owns keys", id => {
    const w = id === "merchant" ? merchant() : fixture(id);
    const input = runEventInput(() => w, c => applyCommand(w, c));
    if (id === "seal") accept(w);
    const notices = w.events.drain().filter(e => e.type === "run-event");
    const latest = notices.at(-1)!;
    expect(input.hint(latest, 100)).toContain(latest.words[0]);
    expect(input.reminder(500)).toBeUndefined();
    expect(input.reminder(1700)).toBe(latest);
    if (id === "seal") {
      for (const letter of latest.words[0]!) input.combat(null, letter);
      expect(input.reminder(4000)).toBeUndefined();
      const progress = w.events.drain().find(e => e.type === "run-event")!;
      expect(input.hint(progress, 4000)).toBe(latest.words.slice(1).join(" · "));
      input.combat("escape", null);
    } else input.merchant.handleAction("escape");
    expect(input.reminder(7000)).toBeUndefined();
  });
  it("leaves combat letters available on a declined offer or after cancelling a word", () => {
    for (const skip of [true,false]) {
      const w = fixture("seal");
      stepRunEvents(w);
      const input = runEventInput(() => w, c => applyCommand(w,c));
      if (skip) expect(input.combat("sell",null)).toBe(true);
      else {
        expect(input.combat("enter",null)).toBe(true);
        expect(input.combat("escape",null)).toBe(true);
      }
      expect(input.combat(null,"a")).toBe(false);
      expect(w.runEvents!.active).toBeNull();
      expect(w.stats.linhSaEarned).toBe(0);
    }
  });
  it.each(["spirit","strays","duel"] as const)("binds %s to the original serials without adding health or foes", id => {
    const w = fixture(id), wave = w.waves.index;
    const beasts = Array.from({length:4}, (_, i) => spawnBeast(w,"phong-lang","A",{ wave, x: i*1000, z: -1000000,
      ...(i===0 && id==="duel" ? { elite: "cuong" as const } : {}) }));
    const hp = beasts.map(b => b.hp);
    const a = accept(w);
    expect(a.targets.length).toBe(id==="spirit" ? 3 : id==="duel" ? 1 : 2);
    if (id === "spirit") {
      expect(a.until - w.tick).toBe(25*60);
      expect(a.spirit).not.toHaveProperty("hp");
    }
    const marked = a.targets.map(ref => w.beasts.list[ref.slot]!);
    if (id === "duel") expect(marked[0]!.elite).toBe("cuong");
    if (id === "strays") expect(eventSpeed(w,marked[0]!,1000)).toBe(1150);
    expect(w.beasts.live).toBe(4);
    expect(beasts.map(b => b.hp)).toEqual(hp);
    eventKill(w,{ ...marked[0]!, serial: 9999 },0);
    expect(a.progress).toBe(0);
    for (const b of marked) eventKill(w,b,0);
    expect(w.runEvents!.active).toBeNull();
    expect(w.stats.linhSaEarned).toBe(ENCOUNTERS[id].gold);
  });
  it.each(["moon","fog"] as const)("limits %s modifiers to the accepted interval", id => {
    const w = fixture(id), hero = w.heroes![0]!;
    const b = spawnBeast(w,"phong-lang","A",{ wave: w.waves.index });
    b.x = hero.x + mToU(14); b.z = hero.z;
    const a = accept(w);
    expect(inEventFog(w,b)).toBe(false);
    b.x++;
    expect(inEventFog(w,b)).toBe(id==="fog");
    expect(eventSpeed(w,b,1000)).toBe(id==="moon" ? 1100 : 1000);
    eventKill(w,b,10);
    expect(a.gold).toBe(id === "moon" ? 10 : 5);
    w.tick = a.until - 1;
    stepRunEvents(w);
    expect(a.gold).toBe(id === "moon" ? 10 : 5);
    expect(inEventFog(w,b)).toBe(false);
    expect(eventSpeed(w,b,1000)).toBe(1000);
  });
  it("remembers a single acceptance when an ambusher falls during the decision", () => {
    const w = fixture("spirit"), wave = w.waves.index;
    const add = () => spawnBeast(w, "phong-lang", "A", { wave, x: 0, z: -1000000 });
    const first = add(); add(); add();
    stepRunEvents(w);
    first.alive = false;
    const a = w.runEvents!.active!;
    applyCommand(w, { type: "run-event", seat: 0, id: "spirit", choice: "accept" });
    expect(a.queued).toBe(true);
    w.tick += 100;
    add();
    stepRunEvents(w);
    expect(a.accepted).toBe(true);
    expect(a.targets.map(t => t.serial)).not.toContain(first.serial);
    expect(a.until - (w.tick + 1)).toBe(25 * 60);
    expect(w.events.drain().some(e => e.type === "rejected")).toBe(false);
  });
  it("pays fifteen rain pulses and never exceeds the energy cap", () => {
    for (const start of [0,98000]) {
      const w = fixture("rain"), a = accept(w);
      w.seats[0]!.chanNguyenPm = start;
      for (; w.tick < a.until; w.tick++) stepRunEvents(w);
      expect(a.qiPm).toBe(Math.min(30000,100000-start));
      expect(w.runEvents!.active).toBeNull();
    }
  });
  it("suppresses offers at low HP or during a boss, and expires without shifting wave timers", () => {
    const w = fixture("treasure");
    applyCommand(w,{type:"hero-hp-band", seat:0, band:1});
    stepRunEvents(w);
    expect(w.runEvents!.active).toBeNull();
    applyCommand(w,{type:"hero-hp-band", seat:0, band:0});
    w.waves.bossStarted = true;
    stepRunEvents(w);
    expect(w.runEvents!.active).toBeNull();
    w.waves.bossStarted = false;
    const a = accept(w);
    w.tick = a.until;
    expect(chooseRunEvent(w,{type:"run-event",id:"treasure",seat:0,choice:"word",word:a.words[0]})).toBe(false);
    stepRunEvents(w);
    expect(w.runEvents!.active).toBeNull();
    expect(w.stats.linhSaEarned).toBe(0);
    expect(hashedFloats(w,HASH_SKIP)).toEqual([]);
  });
  it("replays decisions from a full match with both world and local hashes", () => {
    const run = runSurvival({ ...options, seed:seedFor("seal"), encounter:{policy:"take",previous:[]}, recordLog:true });
    expect(run.log!.some(e => "command" in e && e.command.type === "run-event" && e.command.choice === "word")).toBe(true);
    const { world,local } = runLog(run.header, run.log!, run.endTick);
    expect(run.checkpoints.at(-1)).toEqual({tick:world.tick,world:hashWorldHex(world),local:hashLocalHex(local)});
    expect(hashedFloats(world,HASH_SKIP)).toEqual([]);
  });
  it("rebuilds the live input log through the match runner", () => {
    const runner = createMatchRunner(fixture("treasure").header);
    runner.send({type:"start"});
    while (!runner.finished && runner.world.tick < 18000) {
      const offer = runner.world.cardOffer;
      if (offer) runner.send({type:"card",seat:0,pick:offer.pick,choice:"pass"});
      const w = runner.world;
      if (!offer && w.tick % 6 === 0) {
        const live = w.words.live.filter(x => x.kitSlot >= 0 && !x.jammed && (x.state === "ready" || x.state === "typing"));
        const word = live.find(x => x.typed > 0) ?? live.find(x => x.slot === 2 || x.slot === 4) ?? live[0];
        if (word) runner.send({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97,
          ms: w.tick * 16, origin: quantizeOrigin(runner.local), aim: null });
      }
      const a = runner.world.runEvents!.active;
      if (a) { runner.send({type:"run-event",seat:0,id:a.id,choice:"pass"}); runner.tick(); break; }
      runner.tick();
    }
    runner.stop();
    expect(runner.log.some(e => "command" in e && e.command.type==="run-event")).toBe(true);
    expect(replayCheck(runner)).toMatchObject({same:true,official:{same:true}});
  });
});

function offerAt(seed: number, only?: typeof EVENT_RULES.stock[number], base = fixture("merchant")) {
  const w: World = { ...base, header: { ...base.header, seed }, runEvents: createRunEvents(base.runEvents!.plan) };
  w.phase = "break";
  w.phaseEndsAt = w.tick + 1200;
  w.runEvents!.cardWave = w.waves.index;
  if (only) {
    const other = EVENT_RULES.stock.find(id => id !== only);
    for (const id of EVENT_RULES.stock) if (id !== only && id !== other)
      for (let i = 0; i < CARDS[id].max; i++) w.cards!.owned.push(id);
  }
  stepRunEvents(w);
  return w;
}
function echoTyping() {
  const w = fixture("echo");
  w.runEvents!.lastWord = "star";
  const a = accept(w);
  const input = runEventInput(() => w, c => applyCommand(w, c));
  const key = (c: string) => input.combat(null, c);
  key("s"); key("t");
  function expire() { w.tick = a.until - 1; stepRunEvents(w); w.tick++; }
  return { input, key, expire, w };
}
describe("xg10b", () => {
  it("absorbs only the unfinished suffix from the wave boundary, even before the deadline", () => {
    const w = fixture("treasure");
    const a = accept(w);
    a.words = ["moonstone"];
    const input = runEventInput(() => w, c => applyCommand(w, c));
    const type = (s: string) => [...s].map(c => input.combat(null, c));
    type("moon");
    w.phase = "break";
    stepRunEvents(w);
    w.tick++;
    expect(w.tick).toBeLessThan(a.until);
    expect(type("stonex")).toEqual([true, true, true, true, true, false]);

    const late = echoTyping();
    late.w.waves.index++;
    stepRunEvents(late.w);
    late.w.tick += 32;
    expect(late.key("a")).toBe(false);
  });
  it("accepts the next Seal word before the previous command reaches the sim", () => {
    const w = fixture("seal"), a = accept(w);
    const pending: SimCommand[] = [];
    const input = runEventInput(() => w, c => pending.push(c));
    const type = (s: string) => { for (const c of s) expect(input.combat(null, c)).toBe(true); };
    const [first, second, third] = a.words;
    type(first! + second![0]!);
    expect(a.progress).toBe(0);
    expect(input.feedback()).toEqual({ typed: second![0], wrong: "" });
    applyCommand(w, pending.shift()!);
    type(second!.slice(1) + third!);
    expect(pending).toMatchObject([{ word: second }, { word: third }]);
    for (const c of pending) applyCommand(w, c);
    expect(w.runEvents!.active).toBeNull();
    expect(w.stats.linhSaEarned).toBe(ENCOUNTERS.seal.gold);
  });
  it("carries and hashes fractional Fog bonuses without rounding each kill up", () => {
    const w = fixture("fog"), a = accept(w);
    const b = spawnBeast(w, "phong-lang", "A", { wave: w.waves.index });
    const before = hashWorldHex(w), wallet = w.economy.wallets[0]!, start = wallet.linhSa;
    eventKill(w, b, 1);
    expect(a.gold).toBe(0);
    expect(hashWorldHex(w)).not.toBe(before);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
    for (const [paid, total] of [[0, 0], [1, 1], [3, 2], [2, 3], [1, 4]] as const) {
      eventKill(w, b, paid);
      expect(a.gold).toBe(total);
      expect(wallet.linhSa - start).toBe(total);
    }
  });
});

describe("xg10", () => {
  it.each(EVENT_RULES.stock)("1. grants %s exactly once with its local effect", id => {
    const w = offerAt(1, id), a = w.runEvents!.active!;
    const local = createLocal(0, stage, 1000, "survival");
    const c = { type: "run-event", id: "merchant", seat: 0, choice: "word", word: a.words[a.stock.indexOf(id)] } as const;
    expect(chooseRunEvent(w,c)).toBe(true);
    expect(chooseRunEvent(w,c)).toBe(false);
    w.events.endTick!(); w.tick++; stepLocal(local,w,[]);
    const normal = fixture("merchant"), picked = createLocal(0, stage, 1000, "survival");
    normal.phase = "break";
    normal.cards!.owned.push(...w.cards!.owned.slice(0,-1));
    const [first,second,third] = normal.header.deck;
    const others = EVENT_RULES.stock.filter(c => c !== id);
    normal.cardOffer = { seat:0, pick:1, ids:[id,others[0]!,others[1]!], words:[first!,second!,third!], renewsThisBreak:0 };
    applyCommand(normal, {type:"card",seat:0,pick:1,choice:id});
    normal.events.endTick!(); normal.tick++; stepLocal(picked,normal,[]);
    expect(local.survival).toEqual(picked.survival);
    expect(w.cards!.owned).toEqual(normal.cards!.owned);
    if (id === "jade-dew") expect(local.survival!.healPerCleanWordPm).toBe(CARDS[id].params.cleanWordHealHpPm);
    if (id === "rest-pavilion") expect(local.survival!.breakHealPm).toBe(CARDS[id].params.breakHealHpPm);
    expect(w.events.lastTick().filter(e => e.type === "card-pick")).toMatchObject([{id, seat:0, merchant:true, wordId:""}]);
    expect(w.events.lastTick().some(e => e.type === "word-first-seen")).toBe(false);
    expect(w.cards!.owned.filter(c => c === id)).toHaveLength(1);
  });
  it("1. buying after renewing and passing does not satisfy draft goals", () => {
    const w = offerAt(11), a = w.runEvents!.active!;
    const pick = w.cards!.pick;
    expect(chooseRunEvent(w,{type:"run-event", id:"merchant", seat:0, choice:"word", word:a.words[0]})).toBe(true);
    const { counts } = countGoals([
      {type:"card-renew", tick:1, seat:0, pick, cost:10, renewsTotal:1, renewsThisBreak:1},
      {type:"card-pass", tick:2, seat:0, pick, linhSa:1},
      ...w.events.drain(),
    ], "victory");
    expect(counts.A30).toBeUndefined();
    expect(counts).toMatchObject({A29:0, D07:0, W08:0});
  });
  it("1. buying a card does not reopen the previous draft panel", () => {
    const w = offerAt(11), a = w.runEvents!.active!;
    const host = new TestNode(new TestDocument(), "main");
    const panel = createRunCards(host as unknown as HTMLElement, () => {}, {seat:0, world:()=>w, gloss:()=>null});
    try {
      expect(chooseRunEvent(w,{type:"run-event", id:"merchant", seat:0, choice:"word", word:a.words[0]})).toBe(true);
      panel.onEvents(w.events.drain(), w);
      panel.frame(w, {alpha:0} as FrameInfo);
      expect(host.find(n=>n.className==="ic-run-cards")!.hidden).toBe(true);
    } finally { panel.dispose(); }
  });
  it("2. draws distinct, reproducible stock over 200 seeds", () => {
    const counts = new Map<string,number>();
    const base = fixture("merchant");
    for (let seed = 1; seed <= 200; seed++) {
      const {stock} = offerAt(seed, undefined, base).runEvents!.active!;
      expect(stock).toEqual(offerAt(seed, undefined, base).runEvents!.active!.stock);
      expect(new Set(stock).size).toBe(2);
      for (const id of stock) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(80);
    expect(counts.size).toBe(EVENT_RULES.stock.length);
  });
  it("2. rechecks the offered item limit before charging", () => {
    const w = offerAt(11), a = w.runEvents!.active!;
    const id = a.stock[0]!, wallet = w.economy.wallets[0]!, before = wallet.linhSa;
    for (let n=0; n<CARDS[id].max; n++) w.cards!.owned.push(id);
    expect(chooseRunEvent(w,{type:"run-event", id:"merchant", seat:0, choice:"word", word:a.words[0]})).toBe(false);
    expect(wallet.linhSa).toBe(before);
    expect(chooseRunEvent(w,{type:"run-event", id:"merchant", seat:0, choice:"word", word:a.words[1]})).toBe(true);
    expect(wallet.linhSa).toBe(before-EVENT_RULES.merchantCost);
  });
  it("3. consumes only an ordered suffix within 1.5 key intervals from expiry", () => {
    const a = echoTyping(); a.expire();
    expect(a.key("A")).toBe(true);
    expect(a.key("r")).toBe(true);
    expect(a.key("r")).toBe(false);
    const b = echoTyping(); b.expire();
    expect(b.key("r")).toBe(false);
    expect(b.key("a")).toBe(false);
    const c = echoTyping(); c.expire(); c.w.tick += 30;
    expect(c.key("a")).toBe(true);
    c.w.tick++;
    expect(c.key("r")).toBe(false);
  });
  it("3. keeps the next combat key after a manual exit, even at the deadline", () => {
    const {input,w,key} = echoTyping(), end = w.runEvents!.active!.until;
    w.tick = end-1;
    input.combat("escape",null);
    w.tick++;
    expect(key("a")).toBe(false);
  });
  it("3. filters the suffix before the combat router counts keys", () => {
    const {input,w,expire} = echoTyping();
    const host = new EventTarget(), commands: SimCommand[] = [];
    const router = createInputRouter(host as unknown as Window, {command:c=>commands.push(c),local:()=>{}}, {
      seat:0, now:()=>1, origin:()=>({x:0,z:0}), banQuyetLive:()=>true,
      intercept:(e,action,letter)=>input.combat(action,letter,e.repeat),
    });
    expire();
    for (const key of "arx") host.dispatchEvent(Object.assign(new Event("keydown"),{key,code:"Key"+key.toUpperCase()}));
    router.dispose();
    expect(commands).toMatchObject([{type:"key",letter:23}]);
    expect(w.stats.wrongKeys).toBe(0);
  });
  it("4. sends the latest merchant prefix and mistake into the next reminder", () => {
    const w = offerAt(9), input = runEventInput(()=>w,c=>applyCommand(w,c));
    const offer = w.events.drain().find(e=>e.type==="run-event")!;
    input.hint(offer,100);
    const first = offer.words[0]![0]!;
    input.merchant.handleLetter(first);
    input.merchant.handleLetter("z");
    const update = input.reminder(101)!;
    expect(input.text(update)).toContain("Typed "+first+" · Wrong key z");
    input.merchant.handleLetter(offer.words[0]![1]!);
    expect(input.text(input.reminder(102)!)).not.toContain("Wrong key");
    input.merchant.handleAction("escape");
    expect(input.feedback()).toEqual({typed:"",wrong:""});
  });
  it("4. presents correct prefix and latest mistake without learning keys", () => {
    const {input,key,w} = echoTyping();
    key("z");
    expect(input.feedback()).toMatchObject({typed:"st", wrong:"z"});
    input.combat("backspace",null);
    expect(input.feedback()).toMatchObject({typed:"s", wrong:""});
    expect(w.stats.keys).toBe(0);
  });
  it("5. caps a frenzied wolf after Incense and Moon", () => {
    const w = fixture("moon");
    const b = spawnBeast(w,"phong-lang","A",{wave:w.waves.index,elite:"cuong"});
    w.cards!.owned.push("avarice-incense"); accept(w);
    expect(effectiveSpeedPm(w,b)).toBe(4999000);
  });
  it("6. uses current key names in offer text", () => {
    const w = fixture("rain"); stepRunEvents(w);
    const e = w.events.drain().find(e => e.type === "run-event")!;
    expect(runEventHint(e)).toContain("Gain 2 energy per second for 15 s.");
    expect(runEventHint({...e, id:"seal"})).toContain("Break the seal for 36 Gold.");
    expect(runEventHint({...e, status:"won", qiPm:6000})).toBe("+6 energy");
    expect(runEventHint(e,{enter:"BracketLeft",sell:"BracketRight"})).toContain("[ to accept, ] to skip.");
  });
  it("6. refreshes a remapped prompt without reopening the event", () => {
    const w = fixture("rain"); stepRunEvents(w);
    const offer = w.events.drain().find(e=>e.type==="run-event")!;
    const bindings: Record<string,string> = {};
    const input = runEventInput(()=>w,()=>{},()=>bindings);
    expect(input.hint(offer,100)).toContain("Enter to accept");
    bindings.enter = "BracketLeft";
    bindings.sell = "BracketRight";
    expect(input.text(input.reminder(1600)!)).toContain("[ to accept, ] to skip.");
  });
  it("7. skips unrenderable objectives in the host", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const h = withRunEvents({...basic, seed},stage,{readJson:()=>[],writeJson:()=>true});
      expect(h.runEvents!.ids.some(id => ["strays","spirit","duel"].includes(id))).toBe(false);
    }
  });
  it.each(["strays","spirit","duel"] as const)("7. identifies and clears each %s target", id => {
    const w = fixture(id);
    for (let i=0;i<3;i++) spawnBeast(w,"phong-lang","A",{wave:w.waves.index,...(id==="duel"?{elite:"cuong" as const}:{})});
    const a = accept(w);
    const refs = a.targets.slice();
    for (const ref of refs) eventKill(w,w.beasts.list[ref.slot]!,0);
    const marks = w.events.drain().filter(e=>e.type==="run-event-mark");
    expect(marks).toMatchObject(["warn","cancel"].flatMap(stage => refs.map(beast=>({stage,beast,reason:id}))));
  });
  it.each(["expiry","cancel"] as const)("7. removes surviving marks on %s", reason => {
    const w = fixture("strays");
    for (let i=0;i<2;i++) spawnBeast(w,"phong-lang","A",{wave:w.waves.index});
    const a = accept(w);
    w.events.drain();
    if (reason === "expiry") w.tick = a.until-1;
    else w.phase = "break";
    stepRunEvents(w);
    expect(w.events.drain().filter(e=>e.type==="run-event-mark")).toMatchObject(
      a.targets.map(beast=>({beast, reason:"strays", stage:"cancel"})));
  });
  it("8. pays at least as much for Moon as Fog for the same kills", () => {
    function payout(id:"moon"|"fog") {
      const w = fixture(id), a = accept(w);
      const b = spawnBeast(w,"phong-lang","A",{wave:w.waves.index});
      for (const paid of [1,2,3]) eventKill(w,b,paid);
      w.tick=a.until-1; stepRunEvents(w); return a.gold;
    }
    expect(payout("moon")).toBeGreaterThanOrEqual(payout("fog"));
  });
  it.each([
    ["strays","Defeat the two marked strays in 20 seconds for 18 gold."],
    ["rain","Gain 2 extra Qi each second for 15 seconds."],
    ["moon","Beasts move 10% faster for 20 seconds. Kills pay double gold."],
  ] as const)("9. explains %s", (id,line) => expect(ENCOUNTERS[id].line).toBe(line));
  it("10. waits a quarter second per word before accepting", () => {
    const w = fixture("moon"); stepRunEvents(w);
    const hand = eventHand("standard",1,"take"), commands: SimCommand[] = [];
    const ticks = Math.max(60,ENCOUNTERS.moon.line.split(/\s+/).length * 15);
    for(let t=0;t<ticks;t++,w.tick++) hand(w,commands);
    expect(commands).toHaveLength(0);
    hand(w,commands); expect(commands).toMatchObject([{choice:"accept"}]);
  });
  it("10. can abandon typing after a mistake instead of retrying forever", () => {
    const w = fixture("treasure"); accept(w);
    const commands: SimCommand[] = [];
    for(let seed=1;seed<=200;seed++) {
      const hand = eventHand("child",seed,"take");
      w.tick=600;
      for (let t=0;t<900;t++,w.tick++) {
        const count=commands.length;
        hand(w,commands);
        if (commands.length>count) break;
      }
    }
    expect(commands.some(c=>c.type==="run-event" && c.choice==="pass")).toBe(true);
  });
});
