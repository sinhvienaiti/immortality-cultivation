/** S10: deterministic hands and movement over the real survival match. No learning sender. */
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { registerHooks } from "node:module";
import type { MatchDeps } from "../../src/app/app";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { TRIAL_LESSONS, TRIAL_TOPIC_WORDS as TRIAL_WORDS } from "../../src/content/data/trial-set";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { CHAN_NGUYEN, CONSUMABLES, PRESETS, SIM, SURVIVAL, quantizeOrigin } from "../../src/content/rules";
import type { LiveWord, LocalInput, LocalState, MechanismId, PointU, Preset, ReplayHeader, SimCommand, Slot4Choice, World, WordRecord } from "../../src/content/types";
import { HumanTypist, botParams, type BotId, type KeyEvent, type TypistParams } from "../../src/kit/balance/typist";
import { createRng } from "../../src/kit/platform/rng";
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from "../../src/local/index";
import { insideShape } from "../../src/local/zones";
import { hashLocal, hashWorld, hex32 } from "../../src/sim/hash";
import { paceFor } from "../../src/sim/pace";
import { areaVictims } from "../../src/sim/combat";
import { groundPoint } from "../../src/sim/skills";
import { typedTotal, supportTotal } from "../../src/sim/shares";
import { shopOpen, upgradePrice } from "../../src/sim/shop";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { inTelegraph } from "../../src/sim/telegraph";
import { createWorld, heroPos, step, stepMatch } from "../../src/sim/world";
import { pretendRecords } from "../../src/tinh-tu/sim/lesson";
import { buildDeck, groupForRecord } from "../../src/typing/deck";

// loadMatch lives with the page. Ignore its font-only imports in Node, without a DOM or source edits.
const cssHook = registerHooks({ load: (url, context, nextLoad) => url.endsWith(".css") ? { format: "module", source: "export {};", shortCircuit: true } : nextLoad(url, context) });
const { loadMatch, matchRulesHash } = await import("../../src/app/app");
cssHook.deregister();

export type Policy = "no-type" | "stand" | "mobile";
export interface SurvivalOptions {
  seed: number;
  preset: Preset;
  bot: BotId;
  policy: Policy;
  slot4?: Slot4Choice;
  /** Full matches stop at 13 minutes. Tests stop at 3,600, even after an early defeat. */
  maxTicks?: number;
  minTicks?: number;
  /** A second, hash-checked run splits stepMatch to time only the world step. */
  profileStep?: boolean;
}
export interface Checkpoint { tick: number; world: string; local: string }
export interface WaveHp { wave: number; tick: number; hp: number; hpMax: number; pct: number }
export interface WaveTiming { wave: number; maxLive: number; samples: number; meanMs: number; p95Ms: number }
export interface SurvivalRun {
  seed: number; preset: Preset; bot: BotId; policy: Policy;
  header: ReplayHeader;
  outcome: "victory" | "defeat" | "timeout";
  endTick: number; simulatedTicks: number; endWave: number; endedThrough: number;
  hp: number; hpMax: number; waveHp: WaveHp[];
  damage: { typed: number; total: number; slot1: number; mechanism: number; consumable: number; formation: number; auto: number; typedBySlot: number[]; seal: number; cleanse: number };
  economy: { earned: number; spent: number; left: number };
  incoming: { bySpecies: Record<string, number>; byDef: Record<string, number>; lethal: { species: string; def: string; tick: number } | null };
  control: { hardTicks: number; foeTicks: number; maxBeastPct: number; worst: { tick: number; serial: number; species: string; age: number; hardTicks: number; mode: string } | null };
  stats: { words: number; keys: number; wrongKeys: number; strayKeys: number; kills: number; maxLive: number; movedTicks: number; releases: number; ultimates: number; rejected: Record<string, number> };
  checkpoints: Checkpoint[];
  timing: WaveTiming[];
}

const pretend = pretendRecords(TRIAL_WORDS, TRIAL_LESSONS);
export const SURVIVAL_RECORDS: readonly WordRecord[] = TRIAL_WORDS.map((word) => {
  const record = pretend.get(word.text) ?? null;
  return { wordId: word.text, text: word.text, level: word.level, group: groupForRecord(record), mastery: record?.mastery ?? 0, recalls: 0 };
});
export const MAX_TICKS = 13 * 60 * SIM.tickHz;

export function survivalHeader(options: SurvivalOptions): ReplayHeader {
  // CB1 compares an idle reference player, rather than changing the match pace to zero WPM.
  const params = botParams(options.bot === "no-type" ? "standard" : options.bot);
  const deps: MatchDeps = {
    ledger: () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) }),
    buildDeck, kPm: (profile) => paceFor(profile).kPm, rulesHash: matchRulesHash,
  };
  return loadMatch({
    mode: "survival", seed: options.seed, stage: THANH_THACH_AI, preset: options.preset,
    pacing: true, loadout: { guard: "ward", tamPhap: "kiem-tam", ...(options.slot4 === undefined ? {} : { slot4: options.slot4 }) },
    profile: { e: params.wpm, a: Math.round(params.accuracy * 1000), cv: Math.round(params.cv * 1000) },
    records: SURVIVAL_RECORDS, level: 2, dueCount: 0, nowMs: 10_000_000,
  }, deps).header;
}

export function nearby(world: World, x: number, z: number, radius = 3 * SIM.uPerM): number {
  return world.beasts.list.filter((b) => b.alive && (b.x - x) ** 2 + (b.z - z) ** 2 <= radius ** 2).length;
}
const dangerAt = (world: World, x: number, z: number): boolean => world.telegraphs.active.some((t) => !t.cancelled && t.strikeTick >= world.tick && inTelegraph(t, x, z));
const DIRECTIONS = [
  { x: 0, z: -1000, mask: 1 }, { x: 707, z: -707, mask: 9 }, { x: 1000, z: 0, mask: 8 }, { x: 707, z: 707, mask: 10 },
  { x: 0, z: 1000, mask: 2 }, { x: -707, z: 707, mask: 6 }, { x: -1000, z: 0, mask: 4 }, { x: -707, z: -707, mask: 5 },
] as const;

/** Fixed order breaks ties. Score the next half-second and reject directions crossing the field. */
export function mobileArrows(world: World, local: LocalState): number {
  const pos = heroPos(world, local.seat) ?? local;
  if (nearby(world, pos.x, pos.z) < 4 && !dangerAt(world, pos.x, pos.z)) return 0;
  const f = world.stage.field;
  const margin = SIM.uPerM / 2;
  let best = Infinity;
  let mask = 0;
  for (const dir of DIRECTIONS) {
    const x = pos.x + dir.x * 2.5 * SIM.uPerMm;
    const z = pos.z + dir.z * 2.5 * SIM.uPerMm;
    if (x < f.minXMm * SIM.uPerMm + margin || x > f.maxXMm * SIM.uPerMm - margin || z < f.minZMm * SIM.uPerMm + margin || z > f.maxZMm * SIM.uPerMm - margin) continue;
    const score = nearby(world, x, z) * 1000 + (dangerAt(world, x, z) ? 1_000_000 : 0);
    if (score < best) { best = score; mask = dir.mask; }
  }
  return mask;
}

const identity = (word: LiveWord): string => [word.index, word.born, word.wordId, word.kitSlot].join(":");
/** Read the visible ward and tells; estimate recognition and remaining keys without drawing RNG. */
export function defensiveWard(world: World, seat: number, params = botParams("standard")): LiveWord | undefined {
  const pos = heroPos(world, seat)!;
  const word = world.words.live.find((w) => w.seat === seat && w.slot === 3 && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing"));
  if (!word || world.seats[seat]!.loadout.guard !== "ward") return undefined;
  const familiarity = word.assumed || word.group === "known" ? "known" : word.group === "new" ? "new" : "learning";
  const recognize = params.recognize[familiarity];
  const crowd = world.words.live.filter((w) => w.kitSlot >= 0).length >= params.crowdAt ? 1 - params.crowdDrop : 1;
  const speed = params.wpm * crowd * (1 - Math.min(0.3, params.fatigue * world.tick / 36000));
  const ticks = Math.ceil(SIM.tickHz * ((recognize[0] + recognize[1]) / 2 + Math.max(0, word.text.length - word.typed - 1) * 12 / speed)) + 2;
  return world.telegraphs.active.some((t) => !t.cancelled && t.strikeTick - world.tick >= ticks && inTelegraph(t, pos.x, pos.z)
    && !world.wards.list.some((w) => w.seat === seat && w.charges > 0 && w.untilTick > t.strikeTick)) ? word : undefined;
}
export function chooseWord(world: World, seat: number, params: TypistParams = botParams("standard")): LiveWord | undefined {
  const ward = defensiveWard(world, seat, params);
  if (ward) return ward;
  const pos = heroPos(world, seat)!;
  const crowded = nearby(world, pos.x, pos.z) >= 4;
  const full = world.seats[seat]!.chanNguyenPm >= CHAN_NGUYEN.full * 1000;
  const rank = (w: LiveWord): number => w.slot === 5 && full ? 0 : w.kind === "seal" ? 1 : w.slot === 3 && crowded ? 2 : w.slot === 2 ? 3 : w.slot === 4 ? 4 : w.slot === 1 ? 5 : 99;
  return world.words.live.filter((w) => w.seat === seat && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing") && rank(w) < 99)
    .sort((a, b) => rank(a) - rank(b) || a.born - b.born || a.index - b.index)[0];
}

const MECH_ORDER: readonly MechanismId[] = ["kiem-thung", "loi-phu-tru", "phong-an-vong"];
/** A person presses Space when a target exists, rather than flooding rejected presses every tick. */
function ultimateTarget(world: World, origin: PointU): boolean {
  const effect = SCHOOL_KIEM.find((skill) => skill.slot === 5)!.effect;
  if (effect.kind !== "ultimate") return false;
  const radius = effect.radiusMm * SIM.uPerMm;
  const point = groundPoint(world, null, origin, SURVIVAL.pushes.ultimate.clusterRangeMm * SIM.uPerMm, radius);
  return point !== null && areaVictims(world, point.x, point.z, radius).length > 0;
}
/** One real shop command at a time, with menu time charged to the HumanTypist. */
export function shopCommand(world: World, seat: number): SimCommand | undefined {
  if (!shopOpen(world)) return undefined;
  const money = world.economy.wallets[seat]!.linhSa;
  // Build the kit in order, then upgrade it in that same order.
  for (const [index, mech] of MECH_ORDER.entries()) {
    const slot = world.mechanisms.slots[index]!;
    if (slot.mech === null && money >= MECHANISM_DEFS[mech].price) return { type: "place", seat, slot: index, mech };
  }
  for (const index of MECH_ORDER.keys()) {
    const slot = world.mechanisms.slots[index]!;
    const price = upgradePrice(slot);
    if (price > 0 && money >= price) return { type: "upgrade", seat, slot: index };
  }
  const slots = world.consumables.seats[seat]!.slots;
  const existing = slots.find((s) => s.item === "hoi-xuan-dan");
  const room = existing ? existing.count < CONSUMABLES.stack : slots.some((s) => s.item === null || s.count === 0);
  if (money >= CONSUMABLE_DEFS["hoi-xuan-dan"].price && room) return { type: "buy", seat, item: "hoi-xuan-dan" };
  return undefined;
}

export function runSurvival(options: SurvivalOptions): SurvivalRun {
  const header = survivalHeader(options);
  const world = createWorld(THANH_THACH_AI, options.seed, header);
  const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
  const botSalt = options.bot === "child" ? 11 : options.bot === "fast" ? 17 : 5;
  const typist = new HumanTypist(botParams(options.bot, { tactics: options.policy === "no-type" ? "none" : "fair" }), createRng((options.seed ^ 0xb07b07 ^ botSalt) >>> 0).ai);
  let target = "";
  let queue: { at: number; event: KeyEvent }[] = [];
  let menuAt = 0;
  let movedTicks = 0;
  let releases = 0;
  let ultimates = 0;
  let endTick: number | null = null;
  let endWave = 0;
  let maxBeastPct = 0;
  let worst: SurvivalRun["control"]["worst"] = null;
  const rejected: Record<string, number> = {};
  const waveHp: WaveHp[] = [];
  const checkpoints: Checkpoint[] = [];
  const timings = new Map<number, { samples: number[]; maxLive: number }>();
  const incoming: SurvivalRun["incoming"] = { bySpecies: {}, byDef: {}, lethal: null };
  const maxTicks = Math.min(options.maxTicks ?? MAX_TICKS, MAX_TICKS);
  const minTicks = Math.min(options.minTicks ?? 0, maxTicks);
  const mark = (): void => { checkpoints.push({ tick: world.tick, world: hex32(hashWorld(world)), local: hex32(hashLocal(local)) }); };
  while (world.tick < maxTicks && (endTick === null || world.tick < minTicks)) {
    const commands: SimCommand[] = [];
    const inputs: LocalInput[] = [];
    const active = endTick === null;
    const origin = quantizeOrigin(local);
    if (active && options.policy === "mobile" && world.tick % 30 === 0) inputs.push({ type: "arrows", mask: mobileArrows(world, local) });
    if (active && options.policy !== "no-type") {
      if (shopOpen(world) && world.tick >= menuAt) {
        const command = shopCommand(world, 0);
        if (command) { commands.push(command); menuAt = world.tick + typist.lookAway(); }
      }
      const stock = world.consumables.seats[0]!;
      const pill = stock.slots.findIndex((s) => s.item === "hoi-xuan-dan" && s.count > 0);
      if (pill >= 0 && local.hp <= local.hpMax * 0.75 && local.healLeft === 0 && world.tick >= stock.cooldownUntil && !local.down) commands.push({ type: "consumable", seat: 0, slot: pill, origin, aim: null });
      if (world.casts.prepared[0] && world.seats[0]!.chanNguyenPm >= CHAN_NGUYEN.full * 1000 && ultimateTarget(world, origin)) {
        commands.push({ type: "ultimate", seat: 0, origin, aim: null }); ultimates += 1;
      }
      let word = world.words.live.find((w) => identity(w) === target && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing"));
      const ward = defensiveWard(world, 0, typist.params);
      if (ward && ward !== word) { word = ward; target = identity(ward); queue = []; }
      if (!word) { word = chooseWord(world, 0, typist.params); target = word ? identity(word) : ""; queue = []; }
      if (word && world.tick >= menuAt) {
        const router = world.words.sessions[0]!.router;
        if (queue.length === 0) {
          const familiarity = word.assumed || word.group === "known" ? "known" : word.group === "new" ? "new" : "learning";
          queue = typist.word(word.text.slice(word.typed), { familiarity, live: world.words.live.filter((w) => w.kitSlot >= 0).length, minute: world.tick / 3600 }).events.map((event) => ({ at: world.tick + event.at, event }));
        }
        const next = queue[0];
        if (next && next.at <= world.tick) {
          if (router.lock >= 0 && router.lock !== word.kitSlot) {
            commands.push({ type: "release", seat: 0 }); releases += 1;
          } else {
            queue.shift();
            if (next.event.kind === "abandon") {
              commands.push({ type: "release", seat: 0 }); releases += 1; target = ""; queue = [];
            } else if (next.event.kind === "key") {
              const letter = next.event.correct ? word.text.charCodeAt(word.typed) - 97 : next.event.key.charCodeAt(0) - 97;
              if (Number.isInteger(letter) && letter >= 0 && letter < 26) commands.push({ type: "key", seat: 0, letter, ms: Math.floor(world.tick * 1000 / SIM.tickHz), origin, aim: null });
            }
            // Wrong keys never enter this router: preserve their delay, skip their Backspace.
          }
        }
      }
    }
    if (active && world.phase === "prep") commands.push({ type: "start" });
    if (active && world.phase === "break" && PRESETS[world.preset].breakMs === "enter" && !commands.some((c) => c.type === "place" || c.type === "upgrade" || c.type === "buy")) commands.push({ type: "continue" });
    const wave = world.waves.index;
    // readWorld pays telegraphs first, then hero-strike events. Keep their source before cleanup/reuse.
    const last = world.events.lastTick();
    const sources = last.flatMap((event) => {
      if (event.type !== "telegraph" || event.stage !== "strike" || event.id <= local.lastStrikeSeen || !insideShape(event, Math.round(local.x / 60), Math.round(local.z / 60))) return [];
      const strike = survivalTelegraphDef(event.def).strike;
      if (strike.playerHp <= 0 && (strike.hpMaxPm ?? 0) <= 0 && strike.knockMm <= 0) return [];
      const beast = event.source ? world.beasts.list[event.source.slot] : undefined;
      return [{ species: beast?.serial === event.source?.serial ? beast!.species : event.def, def: event.def }];
    });
    for (const event of last) if (event.type === "hero-strike" && event.seat === local.seat) sources.push({ species: event.species, def: "hero-strike:" + event.kind });
    let elapsed = 0;
    if (options.profileStep) {
      stepLocal(local, world, inputs);
      const fed = [...commands, ...drainLocalCommands(local)];
      const start = performance.now();
      step(world, fed);
      elapsed = performance.now() - start;
    } else stepMatch(world, local, inputs, commands);
    if (active) {
      if (local.arrows) movedTicks += 1;
      const row = timings.get(wave) ?? { samples: [], maxLive: 0 };
      if (options.profileStep) row.samples.push(elapsed);
      row.maxLive = Math.max(row.maxLive, world.beasts.live); timings.set(wave, row);
      for (const b of world.beasts.list) if (b.hardTicks > 0) {
        const age = Math.max(1, world.tick - b.bornAt);
        const value = b.hardTicks * 100 / age;
        if (value > maxBeastPct) {
          maxBeastPct = value;
          worst = { tick: world.tick, serial: b.serial, species: b.species, age, hardTicks: b.hardTicks, mode: b.mode };
        }
      }
    }
    for (const event of world.events.drain()) {
      if (event.type === "wave-end") waveHp.push({ wave: event.wave, tick: world.tick, hp: local.hp, hpMax: local.hpMax, pct: local.hp * 100 / local.hpMax });
      if (event.type === "rejected") { const key = event.command + ":" + event.reason; rejected[key] = (rejected[key] ?? 0) + 1; }
    }
    let hitIndex = 0;
    for (const event of drainLocalEvents(local)) if (event.type === "player-hit") {
      const source = sources[hitIndex++];
      if (!source || event.amount <= 0) continue;
      incoming.bySpecies[source.species] = (incoming.bySpecies[source.species] ?? 0) + event.amount;
      incoming.byDef[source.def] = (incoming.byDef[source.def] ?? 0) + event.amount;
      if (local.down && local.hp === 0) incoming.lethal = { ...source, tick: event.tick };
    }
    if (endTick === null && (world.phase === "victory" || world.phase === "defeat")) { endTick = world.tick; endWave = world.waves.index; }
    if (world.tick % 600 === 0) mark();
  }
  if (checkpoints.at(-1)?.tick !== world.tick) mark();
  const typed = typedTotal(world.shares);
  const timing = [...timings].map(([wave, row]) => {
    row.samples.sort((a, b) => a - b);
    return { wave, maxLive: row.maxLive, samples: row.samples.length, meanMs: row.samples.length ? row.samples.reduce((a, b) => a + b, 0) / row.samples.length : 0, p95Ms: row.samples[Math.max(0, Math.ceil(row.samples.length * 0.95) - 1)] ?? 0 };
  });
  return {
    seed: options.seed, preset: options.preset, bot: options.bot, policy: options.policy, header,
    outcome: world.phase === "victory" ? "victory" : world.phase === "defeat" ? "defeat" : "timeout",
    endTick: endTick ?? world.tick, simulatedTicks: world.tick, endWave: endTick === null ? world.waves.index : endWave, endedThrough: world.waves.endedThrough,
    hp: local.hp, hpMax: local.hpMax, waveHp,
    damage: { typed, total: typed + supportTotal(world.shares) + world.shares.auto, slot1: world.shares.typedBySlot[1]!, mechanism: world.shares.mechanism, consumable: world.shares.consumable, formation: world.shares.formation, auto: world.shares.auto, typedBySlot: world.shares.typedBySlot.slice(), seal: world.shares.seal, cleanse: world.shares.cleanse },
    economy: { earned: world.stats.linhSaEarned, spent: world.stats.linhSaSpent, left: world.economy.wallets[0]!.linhSa }, incoming,
    control: { hardTicks: world.stats.hardControlTicks, foeTicks: world.stats.foeTicks, maxBeastPct, worst },
    stats: { words: world.stats.words, keys: world.stats.keys, wrongKeys: world.stats.wrongKeys, strayKeys: world.stats.strayKeys, kills: world.stats.kills, maxLive: world.stats.maxLive, movedTicks, releases, ultimates, rejected }, checkpoints, timing,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const options = JSON.parse(process.argv[2] ?? '{"seed":1,"preset":"balanced","bot":"standard","policy":"stand"}') as SurvivalOptions;
  process.stdout.write(JSON.stringify(runSurvival(options)) + "\n");
}
