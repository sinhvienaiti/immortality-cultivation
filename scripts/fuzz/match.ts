import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { goldenHand } from "../balance/golden-hand";
import { soulHand, SURVIVAL_RECORDS, chooseWord, mobileArrows, shopCommand, CardHand } from "../balance/survival-bot";
import { answerRealm, BotTrial, pickupInput } from "../balance/survival-trial";
import { huntSession } from "../../src/content/data/hunt";
import { HIDDEN_PATHS, pathSession } from "../../src/content/data/paths";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { SKILL_REGISTRY, skillIn, checkSkillSet } from "../../src/content/data/skill-registry";
import { activityStage, STAGES, THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { matchMode, PRESETS, quantizeOrigin, SIM } from "../../src/content/rules";
import type { LiveWord, LocalInput, LocalState, ReplayHeader, SimCommand, SkillId, SkillSet, World } from "../../src/content/types";
import { HumanTypist, botParams, type BotId, type KeyEvent } from "../../src/kit/balance/typist";
import { createRng } from "../../src/kit/platform/rng";
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from "../../src/local/index";
import { hashLocal, hashWorld, hex32 } from "../../src/sim/hash";
import { createWorld, step } from "../../src/sim/world";
import { checkTick } from "./guards";

// survival-bot has already loaded the page with Node's font-only hook.
const { loadMatch, defaultMatchDeps } = await import("../../src/app/app");
type Random = ReturnType<typeof createRng>["ai"];
const pick = <T>(r: Random, list: readonly T[]) => list[r.int(0, list.length - 1)]!;
export const ids = SKILL_REGISTRY.map(x => x.id);

export function kit(r: Random, target: readonly SkillId[] = [], visible = false): SkillSet {
  const result = [...target];
  while (result.length < 4) {
    const id = pick(r, SKILL_REGISTRY);
    if (!result.includes(id.id) && !(visible && id.hidden)) result.splice(r.int(0, result.length), 0, id.id);
  }
  if (!checkSkillSet(result)) throw new Error("invalid kit");
  return result;
}

export function scenario(index: number, target?: SkillId[]) {
  const seed = (0x16beef ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
  const r = createRng(seed).ai, runId = "xg16-" + index;
  // Keep the original discovery seeds. Weight later draws towards short stages and king encounters.
  const roll = r.int(0, 99);
  const n = target ? 60 : index < 100 ? roll : roll < 24 ? 0 : roll < 27 ? 13 : roll < 30 ? 16
    : roll < 80 ? 22 : roll < 84 ? 30 : roll < 86 ? 37 : 60;
  const day = 20261201 + r.int(0, 26);
  const route = Array.from({ length: r.int(0, 3) }, () => pick(r, HIDDEN_PATHS.commands));
  const session = n < 12 ? huntSession(runId, seed, pick(r, [0, 1] as const), 1)
    : n < 15 ? pathSession(runId, seed, route, Number(route.length > 0))
    : n < 18 ? { seed: day, activity: { v: 1, id: "daily-trial", day, threshold: pick(r, [75, 80] as const), practiceOnly: true, attempt: 1, runId } as const }
    : n < 29 ? { seed, activity: { v: 1, id: "twin-tide", attempt: 1, runId } as const } : undefined;
  const activity = session?.activity;
  const heart = n >= 29 && n < 37;
  const talisman = n >= 37 && n < 39;
  const arena = heart ? undefined : activity || target ? "open" : pick(r, ["fan", "open", "open", "open", undefined] as const);
  const skills = talisman ? undefined : activity?.id === "daily-trial" || activity?.id === "king-hunt" ? BORROWED_V1 : kit(r, target, activity?.id === "hidden-paths");
  const bot: BotId = !target && r.int(0, 9) < 2 ? pick(r, ["child", "standard", "skilled", "sloppy"] as const) : "fast";
  const wpm = bot === "fast" && !talisman ? pick(r, [85, 110, 140, 165]) : botParams(bot).wpm;
  const p = botParams(bot, { wpm });
  const deps = { ...defaultMatchDeps() };
  deps.ledger = () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) });
  const { header } = loadMatch({
    seed: session?.seed ?? seed, stage: activity ? activityStage(activity) : THANH_THACH_AI,
    activity, mode: heart ? "heart" : "survival", arena,
    spawn: activity?.id === "king-hunt" ? ("spawn" in session! ? session.spawn : "front") : activity ? "front" : pick(r, ["front", "ring"] as const),
    skillMode: talisman ? "talisman" : "slots", iceRain: skills ? "lotus" : undefined,
    path: talisman ? undefined : pick(r, ["sword", "sigil", undefined] as const),
    carry: r.int(0, 1) ? 1 : undefined, pacing: !!r.int(0, 1),
    preset: pick(r, target ? ["relax", "learn"] as const : ["learn", "relax", "balanced", "challenge", "relax"] as const),
    loadout: { guard: "ward", tamPhap: "kiem-tam", skills },
    profile: { e: wpm, a: Math.round(p.accuracy * 1000), cv: Math.round(p.cv * 1000) },
    records: SURVIVAL_RECORDS, level: 2, dueCount: 0, nowMs: 10_000_000,
  }, deps);
  // Same co-op envelope as survivalHeader; registered activities are strictly solo.
  const first = header.seats[0]!;
  const h = !activity && !heart && (target || r.int(0, 2)) ? { ...header,
    seats: [{ ...first, human: true }, { ...first, seat: 1, human: true, profile: { ...first.profile } }] } : header;
  return { index, seed, h, p, bot, target, noise: r.int(5, 30), quit: !target && r.int(1, 40) === 1 ? r.int(240, 2400) : Infinity };
}
type Scenario = ReturnType<typeof scenario>;

class Hand {
  readonly typist;
  private queue: KeyEvent[] = [];
  private word?: LiveWord;
  private since = -1;
  private born = -1;
  constructor(c: Scenario, private seat: number) {
    this.typist = new HumanTypist(c.p, createRng(c.seed ^ (seat + 777)).ai);
  }
  play(w: World, l: LocalState, cast: Set<string>, cmds: SimCommand[]) {
    const seat = this.seat, origin = quantizeOrigin(l);
    if ((l.down || w.casts.prepared[seat]) && w.tick % 6 === 0) cmds.push({ type: "ultimate", seat, origin, aim: null });
    if (l.down) return;
    let word = this.word;
    if (!word || word.born !== this.born || word.kitSlot < 0 || word.jammed || (word.state !== "ready" && word.state !== "typing")) {
      word = undefined;
      if (w.talismans || w.souls) word = chooseWord(w, seat, this.typist.params, l);
      else {
        let best = -1;
        for (const a of w.words.live) {
          if (a.seat !== seat || a.kitSlot < 0 || a.jammed || (a.state !== "ready" && a.state !== "typing")) continue;
          const entry = a.slot ? skillIn(w.seats[seat]!.loadout, a.slot) : undefined;
          const rank = !entry ? 30 : (entry.role === "energy" ? 60 : entry.role === "attack" ? 12 : entry.role === "guard" ? 10 : 5)
            + (a.slot !== 1 && !cast.has(entry.id) ? 25 : 0) + (seat ? a.slot! : 6 - a.slot!);
          if (rank > best) { best = rank; word = a; }
        }
      }
      this.word = word;
      this.queue.length = 0;
      if (!word) return;
      this.born = word.born;
    }
    if (!this.queue.length) {
      const familiarity = word.assumed || word.group === "known" ? "known" : word.group === "new" ? "new" : "learning";
      this.queue = [...this.typist.word(word.text.slice(word.typed), { familiarity, live: w.words.live.filter(x => x.seat === seat && x.kitSlot >= 0).length, minute: w.tick / 3600 }).events];
      this.since = w.tick;
    }
    const e = this.queue[0];
    if (!e || e.at > w.tick - this.since) return;
    const lock = w.words.sessions[seat]!.router.lock;
    if (lock >= 0 && lock !== word.kitSlot) { cmds.push({ type: "release", seat }); return; }
    this.queue.shift();
    if (e.kind === "abandon") { cmds.push({ type: "release", seat }); this.word = undefined; }
    if (e.kind === "key") {
      const letter = (e.correct ? word.text.charCodeAt(word.typed) : e.key.charCodeAt(0)) - 97;
      if (letter >= 0 && letter < 26) cmds.push({ type: "key", letter, seat, origin, aim: null, ms: Math.floor(w.tick * 1000 / SIM.tickHz) });
    }
  }
}

type Frame = { tick: number; inputs: LocalInput[][]; commands: SimCommand[] };
export type Tape = { header: ReplayHeader; frames: Frame[]; ticks: number };
function open(h: ReplayHeader) {
  const w = createWorld(STAGES[h.stageId]!, h.seed, h);
  const locals = h.seats.map(s => createLocal(s.seat, w.stage, w.gPm, matchMode(h)));
  return { w, locals };
}
function digest(w: World, locals: LocalState[]) {
  return [hashWorld(w), ...locals.map(hashLocal)].map(hex32).join("/");
}
const empty: LocalInput[] = [];
type Checkpoint = (tick: number, hash: string) => void;
export function replay(tape: Tape, inspect = false, checkpoint?: Checkpoint) {
  const { w, locals } = open(tape.header);
  let next = 0;
  while (w.tick < tape.ticks) {
    const start = w.tick;
    const frame = tape.frames[next]?.tick === start ? tape.frames[next++] : undefined;
    for (let i = locals.length - 1; i >= 0; i--) {
      const l = locals[i]!;
      stepLocal(l, w, frame?.inputs[i] ?? empty, !!w.talismans?.realm);
      drainLocalCommands(l);
      drainLocalEvents(l);
    }
    step(w, frame?.commands);
    w.events.drain();
    if (w.tick === start) throw Error("stalled replay");
    if (inspect) checkTick(w, locals);
    if (checkpoint && w.tick % 600 === 0) checkpoint(w.tick, digest(w, locals));
  }
  return digest(w, locals);
}

function odd(w: World, l: LocalState, r: Random, commands: SimCommand[]) {
  const seat = l.seat, origin = quantizeOrigin(l);
  const slot = r.int(0, 7);
  switch (r.int(0, 11)) {
    case 0: return commands.push({ type: "loadout", seat, skills: kit(r), guard: "ward", tamPhap: "kiem-tam" });
    case 1: return commands.push({ type: "sell", seat, slot });
    case 2: return commands.push({ type: "buy", seat, item: "hoi-xuan-dan" });
    case 3: return commands.push({ type: "ultimate", seat, origin, aim: null });
    case 4: return commands.push({ type: "card", seat, pick: w.cardOffer?.pick ?? 0, choice: "pass" });
    case 5: return commands.push({ type: "release", seat });
    case 6: return commands.push({ type: "backspace", seat, ms: Math.floor(w.tick*1000/SIM.tickHz) });
    case 7: return commands.push({ type: "consumable", seat, slot, origin, aim: null });
    case 8: return commands.push({ type: "continue" });
    case 9: return commands.push({ type: "review-card", seat, wordId: w.header.deck[0]!.wordId, correct: false });
    default: {
      const letter = r.int(0,25), n = r.int(2,5);
      for (let i = 0; i < n; i++) commands.push({ type: "key", seat, origin, aim: null, letter, ms: Math.floor(w.tick*1000/SIM.tickHz) });
    }
  }
}

export function planMovement(w: World, l: LocalState, lastKill: number, inputs: LocalInput[]) {
  // The Survival hand retreats from crowds. In Heart, walk back to
  // defend the objective if no beast has fallen for a minute.
  const defend = !w.survival && w.tick - lastKill >= 60 * SIM.tickHz;
  inputs.push({ type: "arrows", mask: defend ? 0 : mobileArrows(w, l) });
  if (defend && !l.moveTarget && (l.x || l.z))
    inputs.push({ type: "move-to", point: { x: 0, z: 0 } });
}

export interface Probe {
  start(w: World, locals: LocalState[]): void;
  tick(w: World, locals: LocalState[], stepUs: number): void;
  checkpoint: Checkpoint;
  verify: Checkpoint;
}

export function play(c: Scenario, file: string, probe?: Probe) {
  const { h, seed, bot, index } = c;
  const { w, locals } = open(h);
  probe?.start(w, locals);
  const golden = w.souls?.map((_, seat) => goldenHand(seed, seat));
  const spent = w.souls?.map(() => Array<number>(6).fill(-1));
  const hands = locals.map(l => new Hand(c, l.seat));
  const trials = locals.map(l => new BotTrial(seed, bot, l.seat));
  const cards = new CardHand({ seed, bot, preset: h.preset, policy: "mobile", cardPolicy: "random" });
  const r = createRng(seed ^ 0x716).ai;
  // Leave headroom for the last few normal commands of a match.
  const rate = Math.max(6, c.noise);
  let changedPace = false;
  const cast = new Set<SkillId>();
  const bySeat = locals.map(() => new Set<SkillId>());
  const counts: Partial<Record<SimCommand["type"], number>> = {};
  let downUltimate = 0;
  let boss = false, active = 0, noise = 0, total = 0, dead = 0;
  let lastKill = 0, kills = 0;
  const frames: Frame[] = [];
  const tape: Tape = { header: h, frames, ticks: 0 };
  const inputs = locals.map(():LocalInput[] => []);
  const cmds: SimCommand[] = [];
  const own: SimCommand[] = [];
  try {
    while (w.phase !== "victory" && w.phase !== "defeat" && w.tick < c.quit) {
      if (kills !== w.stats.kills || w.phase !== "wave") {
        kills = w.stats.kills;
        lastKill = w.tick;
      }
      const realm = w.talismans?.realm;
      const waiting = w.phase === "prep" || (w.phase === "break" && !w.cardOffer && PRESETS[w.preset].breakMs === "enter");
      if ((!waiting && ++active > 25 * 60 * SIM.tickHz) || w.tick > 30 * 60 * SIM.tickHz) throw Error("timeout");
      cmds.length = own.length = 0;
      for (const input of inputs) input.length = 0;
      if (realm) {
        for (const a of answerRealm(w, trials)) {
          const { corrected, ...score } = a.score;
          cmds.push({type:"trial-result",seat:a.seat,uid:realm.uid,...score,quit:false});
        }
      } else {
        if (probe && index % 3 === 0 && !changedPace && w.phase === "break" && !w.cardOffer &&
            w.waves.index === 1 && w.waves.endedThrough === 1) {
          changedPace = true;
          cmds.push({ type: "pace-update", seat: 0, kPm: w.seats[0]!.kPm >= 1000 ? 900 : 1100 });
        }
        const card = cards.tick(w);
        if (card) cmds.push(card);
        if (!w.cardOffer) {
          for (const l of locals) {
            const seat = l.seat;
            if (w.tick % 30 === 0) {
              planMovement(w, l, lastKill, inputs[seat]!);
              const item = w.talismans && pickupInput(w,l);
              if (item) inputs[seat]!.push(item);
            }
            const buy = shopCommand(w, seat);
            if (buy) cmds.push(buy);
            const stock = w.consumables.seats[seat]!;
            if (!l.down && l.hp < l.hpMax * .75 && !l.healLeft && w.tick >= stock.cooldownUntil) {
              const slot = stock.slots.findIndex(s => s.item === "hoi-xuan-dan" && s.count > 0);
              if (slot >= 0) cmds.push({type:"consumable",seat,slot,origin:quantizeOrigin(l),aim:null});
            }
            if (l.down) dead++;
            if (spent && !l.down) {
              soulHand(w, l, cmds, spent[seat]!);
              if (golden![seat]!(w, quantizeOrigin(l), cmds)) continue;
            }
            hands[seat]!.play(w, l, cast, cmds);
          }
          if (w.phase === "prep") {
            if (!probe && !c.target && h.loadout.skills && !h.activity && r.int(0, 3) === 0)
              cmds.push({type:"loadout",seat:0,guard:"ward",tamPhap:"kiem-tam",skills:kit(r)});
            cmds.push({ type: "start" });
          }
          if (w.phase === "break" && waiting && !cmds.some(x=>["place","upgrade","buy"].includes(x.type))) cmds.push({type:"continue"});
        }
        // Random arrival, then feedback on actual command counts (a burst costs 2–5).
        if ((cmds.length || w.tick % 30 === 0) && r.int(0,99) < rate * 2 &&
            noise * 100 < rate * (total + cmds.length)) {
          const before = cmds.length;
          odd(w, pick(r,locals), r, cmds);
          // A burst may be truncated at the 30% ceiling, especially in a short retreat.
          const cap = Math.floor((3 * (total + before) - 10 * noise) / 7);
          cmds.length = Math.min(cmds.length, before + Math.max(0, cap));
          noise += cmds.length - before;
        }
      }
      // Early retreats can end before the first random injection. Top up only
      // on the final tick, counting burst keys separately as above.
      if (w.tick + 1 === c.quit) {
        while (noise * 20 < total + cmds.length) {
          const before = cmds.length;
          const room = Math.floor((3 * (total + before) - 10 * noise) / 7);
          if (room < 1) break;
          odd(w, pick(r,locals), r, cmds);
          cmds.length = Math.min(cmds.length, before + room);
          noise += cmds.length - before;
        }
      }
      total += cmds.length;
      for (const cmd of cmds) {
        counts[cmd.type] = (counts[cmd.type] ?? 0) + 1;
        if (cmd.type === "ultimate" && locals[cmd.seat]!.down) downUltimate++;
      }
      for (let i=locals.length-1;i>=0;i--) {
        const l = locals[i]!;
        stepLocal(l, w, inputs[i]!, !!realm);
        own.push(...drainLocalCommands(l));
        drainLocalEvents(l);
      }
      let shieldIndex = realm ? cmds.length : 0;
      for (const x of own) if (x.type === "card-shield") cmds.splice(shieldIndex++, 0, x);
      for (const x of own) if (x.type !== "card-shield") cmds.push(x);
      tape.ticks = w.tick + 1;
      if (cmds.length || inputs.some(a => a.length)) frames.push({tick:w.tick, inputs:inputs.map(a => a.slice()), commands:cmds.slice()});
      const before = probe ? performance.now() : 0;
      step(w, cmds);
      const stepUs = probe ? (performance.now() - before) * 1000 : 0;
      if (w.tick !== tape.ticks) throw Error("stalled");
      checkTick(w, locals);
      if (w.boss.beast !== null || w.boss.defeated) boss = true;
      for (const e of w.events.drain()) {
        if (spent && e.type === "soul-spend") spent[e.seat]![e.slot] = e.tick;
        if (e.type === "cast" && e.state === "resolved" && e.skill && ids.includes(e.skill as SkillId)) {
          cast.add(e.skill as SkillId);
          bySeat[e.seat]!.add(e.skill as SkillId);
        }
      }
      probe?.tick(w, locals, stepUs);
      if (probe && w.tick % 600 === 0) probe.checkpoint(w.tick, digest(w, locals));
    }
    if (noise * 20 < total || noise * 10 > total * 3) throw Error('noise outside 5–30%');
    const hash = digest(w,locals);
    writeFileSync(file, JSON.stringify(tape));
    const actual = replay(JSON.parse(readFileSync(file,"utf8")), false, probe?.verify);
    if (hash !== actual) throw Error("replay " + actual + " vs " + hash);
    unlinkSync(file);
    return {revision:2,index,seed,stage:h.stageId,skills:w.seats.map(s=>s.loadout.skills),preset:h.preset,rules:h.rulesHash,mode:h.activity?.id ?? h.skillMode ?? matchMode(h),arena:h.arena,path:h.path,
      seats:locals.length,wpm:c.p.wpm,carry:h.carry ?? 0,rate,noise,total,counts,downUltimate,dead,boss,bySeat:bySeat.map(set=>[...set]),cast:[...cast],ticks:w.tick,active,
      end:w.phase === "victory" || w.phase === "defeat" ? w.phase : "quit",hash};
  } catch (error) {
    writeFileSync(file, JSON.stringify(tape));
    throw new Error("index " + index + " tick " + w.tick + " " + error, {cause:error});
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const start = Number(process.argv[2] ?? 0);
  const indices = process.argv[2] === "--indices"
    ? process.argv.slice(3).map(Number)
    : Array.from({length: Number(process.argv[3] ?? 1)}, (_, i) => start+i);
  for (const i of indices) {
    const c = scenario(i);
    try { console.log(JSON.stringify(play(c, "scripts/fuzz/failed-"+process.pid+"-"+i+".json"))); }
    catch (e) { console.error(String(e),c.h.stageId); if (!process.env.PROBE) throw e; }
  }
}
