/** M0a measurement only: real match inputs, cold-start deck, no learning sender. */
import { registerHooks } from 'node:module';
import { TRIAL_DECK_WORDS } from '../../src/content/data/trial-set';
import { THANH_THACH_AI } from '../../src/content/data/stage-m0a';
import { skillById } from '../../src/content/data/skill-registry';
import { PRESETS, SIM, quantizeOrigin } from '../../src/content/rules';
import type { LiveWord, LocalInput, ReplayEntry, SimCommand, SkillSet } from '../../src/content/types';
import { BAND_MODES, type BandMode } from '../../src/kit/balance/bands';
import { BOT_IDS, HumanTypist, botParams, type BotId, type KeyEvent, type Tactics } from '../../src/kit/balance/typist';
import { createRng } from '../../src/kit/platform/rng';
import { createLocal } from '../../src/local/index';
import { createWorld, stepMatch } from '../../src/sim/world';
import { hashWorld, hashLocal, hex32 } from '../../src/sim/hash';
import { inTelegraph } from '../../src/sim/telegraph';
import { paceFor } from '../../src/sim/pace';
import { buildDeck } from '../../src/typing/deck';
import { typedTotal, supportTotal } from '../../src/sim/shares';
import { chooseCamp, type FeelProbe } from "./feel-probe";
import { attackRank, bringsNew, slotRole, ultimateTarget, wardSlot } from './bot-skills';
import { mobileArrows, shopCommand } from './survival-bot';
import { typedWordEvent, learningRuleProblems, type IcLearningEvent } from '../../src/app/learning';
const hook = registerHooks({ load: (url, context, next) => url.endsWith('.css') ? { format: 'module', source: 'export {};', shortCircuit: true } : next(url, context) });
const { loadMatch, matchRulesHash } = await import('../../src/app/app');
hook.deregister();

/** `profile` overrides the bot's E (wpm), a and CV (B9 human match, xa109); `record` returns the replay body. */
export interface Scenario extends FeelProbe { seed: number; preset: BandMode; bot: BotId; pacing: boolean; mobile?: boolean; tactics?: Tactics; profile?: { wpm: number; accuracy: number; cv: number }; record?: boolean;
  /** Four-slot match: what ô 2–5 hold; left out of the fixed matrix. */
  skills?: SkillSet;
  /** survival-bot.ts SurvivalOptions.iceRain. */
  iceRain?: "lotus";
  evenHits?: 1 }
export const scenarioName = (s: Scenario): string => s.bot + (s.mobile ? '@mobile' : s.tactics ? '@' + s.tactics : '');
export function matrix(): Scenario[] {
  const rows: Scenario[] = [];
  for (const preset of BAND_MODES) for (let seed = 1; seed <= 20; seed++) {
    for (const bot of BOT_IDS) rows.push({ seed, preset, bot, pacing: true });
    rows.push({ seed, preset, bot: 'standard', pacing: true, mobile: true });
    for (const tactics of ['good', 'poor'] as const) rows.push({ seed, preset, bot: 'standard', pacing: true, tactics });
    rows.push({ seed, preset, bot: 'standard', pacing: false });
  }
  return rows;
}
export function runM0a(options: Scenario, maxTicks = 60 * 60 * 60) {
  const params = botParams(options.bot, { ...(options.tactics ? { tactics: options.tactics } : {}), ...(options.profile ? { wpm: options.profile.wpm, accuracy: options.profile.accuracy, cv: options.profile.cv } : {}) });
  const body: ReplayEntry[] | undefined = options.record ? [] : undefined;
  const rng = createRng((options.seed ^ 0xb07b07) >>> 0);
  const hand = new HumanTypist(params, rng.ai);
  const original = loadMatch({ ...(options.evenHits === 1 ? { evenHits: 1 as const } : {}),
    ...(options.iceRain ? { iceRain: options.iceRain } : {}), mode: 'heart', seed: options.seed, stage: THANH_THACH_AI, preset: options.preset,
    pacing: options.pacing, loadout: { guard: 'ward', tamPhap: 'kiem-tam', ...(options.skills ? { skills: options.skills } : {}) },
    profile: { e: options.bot === 'no-type' ? 35 : params.wpm, a: Math.round(params.accuracy * 1000), cv: Math.round(params.cv * 1000) },
    records: TRIAL_DECK_WORDS.map(w => ({ wordId: w.en, text: w.en, level: w.level, group: 'new', mastery: 0, recalls: 0 })), level: 2, dueCount: 0, nowMs: 10000000,
  }, { buildDeck, kPm: p => paceFor(p).kPm, rulesHash: matchRulesHash,
    ledger: () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) }) }).header;
  const header = options.mask ? { ...original, feel: options.mask } : original;
  const world = createWorld(THANH_THACH_AI, options.seed, header);
  const local = createLocal(0, world.stage, world.gPm);
  const checkpoints: { tick: number; world: string; local: string }[] = [];
  const mark = () => checkpoints.push({ tick: world.tick, world: hex32(hashWorld(world)), local: hex32(hashLocal(local)) });
  let target = '', queue: { at: number; event: KeyEvent }[] = [], menuAt = 0, selectAt = 0, breakAt = -1;
  let maxLive = 0, unsafe = 0, assumed = 0, completed = 0, casts = 0, tier2Ticks = 0, castMismatchTicks = 0;
  const drafts: IcLearningEvent[] = [], seen = new Map<string, { tick: number; wave: number }[]>();
  /** Every meeting of a word first met as new: it is dealt as "learning" from the second on, which `seen` (and `repeats`) misses. */
  const later = new Map<string, { tick: number; wave: number }[]>();
  const identity = (w: LiveWord) => `${w.index}:${w.born}:${w.wordId}`;
  while (world.tick < maxTicks && world.phase !== 'victory' && world.phase !== 'defeat') {
    const commands: SimCommand[] = [];
    const inputs: LocalInput[] = options.mobile && world.tick % 30 === 0 ? [{ type: 'arrows' as const, mask: mobileArrows(world, local) }] : [];
    // Recover cast range after a boss retreat, including stragglers after its death.
    // Use real movement inputs; mobile dodge inputs retain priority.
    if (options.bot !== 'no-type' && world.phase === 'boss' && world.tick % 30 === 0 && !inputs.some(i => i.type === 'arrows' && i.mask !== 0)) {
      const target = world.beasts.list.filter(b => b.alive).sort((a, b) =>
        Math.hypot(a.x - local.x, a.z - local.z) - Math.hypot(b.x - local.x, b.z - local.z) || a.serial - b.serial)[0];
      const line = skillById('nhat-tuyen-xuyen-van').def.effect, volley = skillById('ngu-kiem-quyet').def.effect;
      if (target && line.kind === 'line' && volley.kind === 'line-volley') {
        // Custom sets need not have Cloudpiercer. Sword Command is guaranteed,
        // but the area cap rounds down to zero on a swarm's last HP. Let the
        // targeted Flying Sword finish it. Leave room for cast-origin rounding.
        const auto = skillById('phi-kiem').def.effect;
        const range = target.cluster >= 0 && target.hp === 1 && auto.kind === 'auto' ? auto.rangeMm : volley.rangeMm;
        const reach = options.skills ? range : line.lengthMm;
        const origin = options.skills ? quantizeOrigin(local) : local;
        if (Math.hypot(origin.x - target.x, origin.z - target.z) > reach * SIM.uPerMm) {
          const dx = local.x - target.x, dz = local.z - target.z, distance = Math.hypot(dx, dz);
          const standOff = (options.skills ? range - SIM.originQuantumMm : volley.rangeMm) * SIM.uPerMm;
          inputs.push({ type: 'move-to', point: { x: Math.round(target.x + dx * standOff / distance), z: Math.round(target.z + dz * standOff / distance) } });
        }
      }
    }
    if (world.phase === 'prep') commands.push({ type: 'start' });
    if (world.phase === 'break') {
      if (breakAt < 0) breakAt = world.tick;
      if (PRESETS[world.preset].breakMs === 'enter' && world.tick - breakAt >= 900) commands.push({ type: 'continue' });
    } else breakAt = -1;
    if (params.tactics !== 'none' && world.tick >= menuAt) {
      const buy = shopCommand(world, 0);
      if (buy) { commands.push(buy); menuAt = world.tick + hand.lookAway(); }
    }
    if (options.bot !== 'no-type' && world.tick >= menuAt) {
      if (world.casts.prepared[0] && world.beasts.live > 0 && (!options.skills || ultimateTarget(world, 0, quantizeOrigin(local)))) commands.push({ type: 'ultimate', seat: 0, origin: quantizeOrigin(local), aim: null });
      let word = world.words.live.find(w => identity(w) === target && w.kitSlot >= 0 && !w.jammed && (w.state === 'ready' || w.state === 'typing'));
      if (!word) {
        queue = []; target = '';
        if (world.tick >= selectAt) {
          const ward = world.words.live.find(w => w.seat === 0 && wardSlot(world, 0, w.slot) && w.kitSlot >= 0 && !w.jammed && (w.state === 'ready' || w.state === 'typing') && world.telegraphs.active.some(t => !t.cancelled && t.strikeTick-world.tick >= Math.ceil((w.text.length*12/Math.max(1,params.wpm)+0.6)*60) && inTelegraph(t,local.x,local.z)));
          const rank = (w: LiveWord) => {
            if (w.kind === 'cleanse' || w.kind === 'seal') return w.kind === 'seal' ? 1 : 0;
            const role = slotRole(world, 0, w.slot);
            return role === 'energy' ? 2 : role === 'attack' ? attackRank(w.slot!, 3) : w === ward ? 5 : role === 'stream' ? 6 : 99;
          };
          const ready = world.words.live.filter(w => w.seat === 0 && w.kitSlot >= 0 && !w.jammed && (w.state === 'ready' || w.state === 'typing') && rank(w) < 99).sort((a,b) => rank(a)-rank(b) || a.born-b.born || a.index-b.index);
          word = params.tactics === 'poor' && ready.length ? ready[rng.ai.int(0, ready.length - 1)] : ready[0];
          if (word) {
            target = identity(word);
            selectAt = world.tick; // the typist's own reflex and look-away already pace word choice (xa92 fix 06/12)
            queue = hand.word(word.text.slice(word.typed), { familiarity: word.assumed || word.group === 'known' ? 'known' : word.group === 'new' ? 'new' : 'learning', live: ready.length, minute: world.tick / 3600 }).events.map(event => ({ at: selectAt + event.at, event }));
          }
        }
      }
      if (word && queue.length === 0) queue = hand.word(word.text.slice(word.typed), { familiarity: word.assumed ? 'known' : 'new', live: world.words.liveCap, minute: world.tick/3600 }).events.map(event => ({ at: world.tick + event.at, event }));
      const next = queue[0];
      if (word && next && next.at <= world.tick) {
        const router = world.words.sessions[0]!.router;
        if (router.lock >= 0 && router.lock !== word.kitSlot) commands.push({ type: 'release', seat: 0 });
        else {
          queue.shift();
          if (next.event.kind === 'abandon') { commands.push({ type: 'release', seat: 0 }); target = ''; queue = []; }
          else if (next.event.kind === 'key') {
            const letter = next.event.correct ? word.text.charCodeAt(word.typed) - 97 : next.event.key.charCodeAt(0) - 97;
            if (letter >= 0 && letter < 26) commands.push({ type: 'key', seat: 0, letter, ms: Math.floor(world.tick * 1000 / 60), origin: quantizeOrigin(local), aim: null });
          }
          // Wrong letters are rejected by the real router; Backspace consumes its planned delay.
        }
      }
    }
    if (world.feel) chooseCamp(world, commands);
    const startMs = options.clock ? performance.now() : 0;
    stepMatch(world, local, inputs, commands, body);
    options.clock?.(performance.now()-startMs);
    options.watch?.(world,local);
    maxLive = Math.max(maxLive, world.words.live.filter(w => w.kitSlot >= 0 && (w.state === 'ready' || w.state === 'typing')).length);
    if (world.words.sessions.some(session => session.letters.partner.some(partner => partner >= 0))) tier2Ticks++;
    for (const e of world.events.drain()) {
      if (e.type === 'word-assigned') {
        if (e.assumed) assumed++;
        if (!e.assumed && !header.deck.find(w => w.wordId === e.wordId)?.assumed && (!bringsNew(world.seats[0]!.loadout, e.slot) || world.waves.index > 2)) unsafe++;
        if (e.group === 'new' || later.has(e.wordId)) { const at = later.get(e.wordId) ?? []; at.push({ tick: world.tick, wave: world.waves.index }); later.set(e.wordId, at); }
        if (e.group === 'new') { const entries = seen.get(e.wordId) ?? []; entries.push({ tick: world.tick, wave: world.waves.index }); seen.set(e.wordId, entries); }
      }
      if (e.type === 'word-complete') { completed++; if (e.scored) drafts.push(typedWordEvent(e, '2026-12-06T00:00:00.000Z', { dryRun: true, bot: true, wave: world.waves.index })); }
      if (e.type === 'cast' && e.state === 'resolved') casts++;
    }
    if (world.casts.nextAction.reduce((a,b)=>a+b,0) !== completed) castMismatchTicks++;
    if (world.tick % 600 === 0) mark();
  }
  if (checkpoints.at(-1)?.tick !== world.tick) mark();
  const outcome = world.phase === 'victory' ? 'won' : world.phase === 'defeat' ? 'lost' : 'quit';
  const learningProblems = learningRuleProblems(drafts);
  /** How many meetings of each entry count: 45 s apart, before wave 4 (HC8). */
  const counted = (entries: { tick: number; wave: number }[]): number => {
    let last = -2700, count = 0;
    for (const e of entries) if (e.wave < 4 && e.tick-last >= 2700) { count++; last = e.tick; }
    return count;
  };
  const repeats = [...seen.values()].every(entries => counted(entries) >= (options.bot === 'child' ? 2 : 3));
  const met = [...later.values()].map(counted);
  const endState = { phase: world.phase, beastsLive: world.beasts.live,
    words: world.words.live.filter(w => w.seat === 0).map(w => ({ kind: w.kind, slot: w.slot, kitSlot: w.kitSlot, state: w.state, jammed: w.jammed })) };
  return { options, header, checkpoints, outcome, endTick: world.tick, endWave: world.waves.index, endState,
    flow: world.director.kit.meter.summary(outcome), pace: world.director.kit.pace.summary(),
    damage: { typed: typedTotal(world.shares), other: supportTotal(world.shares), slot1: world.shares.typedBySlot[1] ?? 0 },
    learning: { drafts: drafts.length, problems: learningProblems, unsafe, assumed, repeats, met, newWords: seen.size, maxLive, tier2Ticks }, completed, casts, castMismatchTicks, duplicateActions: world.casts.duplicates,
    learnOk: drafts.length > 0 && !learningProblems.length && unsafe === 0 && repeats && tier2Ticks === 0 && maxLive <= (options.preset === 'relax' ? 5 : 8),
    ...(body ? { replay: { header, body, tail: checkpoints } } : {}) };
}
export type M0aRun = ReturnType<typeof runM0a>;
