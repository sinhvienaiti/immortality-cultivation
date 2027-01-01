import { consumeDevTrial, scenarios } from "./dev-commands";
/** T4: the realm freezes gameplay between ticks; wall time belongs to the app. */
import { GRADES, TALISMANS, TRIALS } from "../content/data/talismans";
import { SCHOOL_KIEM } from "../content/data/school-kiem";
import { SURVIVAL, TALISMAN_RULES } from "../content/rules";
import type { CardWordEffect, DeckWord, TalismansState, GradeId, PendingRealmOpen, SimCommand, TalismanRealm, TalismanTier, TrialKind, TrialResult, World } from "../content/types";
import { emit } from "./events";
import { mmToU, msToTicks } from "./fixed";
import { groundPoint, skillTarget } from "./skills";
import { addPity, applyTalismanSlot, applyBacklash, consumeTalisman, startRealmCooldown } from "./talismans";
import { cardParam, cardStacks, cardValue } from "./card-effects";
import { cardProc, onCardTrialApplied, syncCardWave } from "./card-word";
import { syncTalismanWords } from "./words";

export { TRIAL_SEED_SALT } from "./talismans";
export type TrialSpec = { readonly kind: TrialKind; readonly tier: TalismanTier; readonly allowedSlips?: number };
export interface TrialGrade { readonly grade: GradeId; readonly accBps: number; readonly speedBps: number }

/** No grade enters a command. An empty bot-only trial is handled by openPendingRealms. */
export function gradeTrial(results: readonly TrialResult[], trial: TrialSpec): TrialGrade {
  if (results.length === 0) return { grade: "adept", accBps: 9000, speedBps: 7500 };
  const n = results.length;
  const accBps = Math.floor(results.reduce((a, r) => a + r.accBps, 0) / n);
  const speedBps = Math.floor(results.reduce((a, r) => a + r.speedBps, 0) / n);
  const allowed = trial.allowedSlips ?? TRIALS[trial.kind].tiers[trial.tier].slips;
  const failed = results.filter(r => r.timedOut || r.quit || r.slips > allowed).length;
  const tooManySlips = results.reduce((a, r) => a + r.slips, 0) > allowed * n;
  if (tooManySlips || failed * TALISMAN_RULES.team.backlashShareDenominator > n * TALISMAN_RULES.team.backlashShareNumerator) return { grade: "backlash", accBps, speedBps };
  const questions = trial.kind !== "scripture";
  for (const row of Object.values(GRADES)) {
    if (row.id === "backlash") continue;
    if (accBps >= row.accBps && speedBps >= row.speedBps && (!row.needsZeroQuestionErrors || !questions || results.every(r => r.questionErrors === 0))) return { grade: row.id, accBps, speedBps };
  }
  return { grade: "novice", accBps, speedBps };
}

/** Shared by live holding, sim application and closing-tick detection. */
export function acceptTrialResult(realm: TalismanRealm | undefined, held: readonly SimCommand[], cmd: TrialResult): boolean {
  if ("grade" in cmd) return false;
  if (!realm || cmd.uid !== realm.uid || !realm.waitingSeats.includes(cmd.seat) || realm.results[cmd.seat] !== undefined
    || held.some(r => r.type === "trial-result" && r.seat === cmd.seat)) return false;
  const limit = Math.floor(Number.MAX_SAFE_INTEGER / Math.max(1, realm.waitingSeats.length));
  if (![cmd.seat, cmd.uid, cmd.accBps, cmd.speedBps, cmd.questionErrors, cmd.slips].every(v => Number.isSafeInteger(v) && v >= 0 && v <= limit)) return false;
  if (cmd.longWordsCorrect !== undefined && (!Number.isInteger(cmd.longWordsCorrect) || cmd.longWordsCorrect < 0 || cmd.longWordsCorrect > 18)) return false;
  return cmd.accBps <= 10000 && typeof cmd.quit === "boolean" && typeof cmd.timedOut === "boolean" && typeof cmd.keysDigest === "string" && /^[0-9a-fA-F]{8}$/.test(cmd.keysDigest);
}

/** Do not copy unvalidated runtime fields into hashed state. */
export function copyTrialResult(cmd: TrialResult): TrialResult {
  return { type: "trial-result", seat: cmd.seat, uid: cmd.uid, accBps: cmd.accBps, speedBps: cmd.speedBps,
    questionErrors: cmd.questionErrors, slips: cmd.slips, timedOut: cmd.timedOut, quit: cmd.quit, keysDigest: cmd.keysDigest,
    ...((cmd.longWordsCorrect ?? 0) > 0 ? { longWordsCorrect: cmd.longWordsCorrect } : {}) };
}

export function isClosingTick(world: World, batch: readonly SimCommand[]): boolean {
  const realm = world.talismans?.realm;
  if (!realm) return false;
  const held: TrialResult[] = [];
  for (const cmd of batch) if (cmd.type === "trial-result" && acceptTrialResult(realm, held, cmd)) held.push(cmd);
  return realm.waitingSeats.every(seat => realm.results[seat] !== undefined || held.some(r => r.seat === seat));
}

/** Team grading is the authority; freeze its card modifiers before resolving the cast. */
export function onTrialGraded(world: World, realm: TalismanRealm, grade: TrialGrade, actionId = -1): CardWordEffect | undefined {
  if (!world.talismans || !world.cards?.owned.length || realm.ownerSeat !== 0) return undefined;
  syncCardWave(world);
  const seat = realm.ownerSeat, c = world.cards.counters;
  const mastery = grade.grade === "mastery" || grade.grade === "heaven-sent";
  let insight = false;
  if (cardStacks(world, "insight-resonance", seat)) {
    c.insightStreak = mastery ? (c.insightStreak ?? 0) + 1 : 0;
    const n = cardValue(world, "insight-resonance", "consecutiveTrials", seat);
    if (c.insightStreak >= n) { c.insightStreak -= n; insight = true; }
  }
  if (cardStacks(world, "swift-brush", seat) && grade.speedBps >= cardValue(world, "swift-brush", "speedBps", seat)) addPity(world, cardValue(world, "swift-brush", "pityHalf", seat));
  const results = realm.waitingSeats.map(s => realm.results[s]!);
  const perfect = results.length > 0 && results.every(r => r.slips === 0 && r.questionErrors === 0 && !r.timedOut && !r.quit);
  const clean = grade.grade !== "novice";
  const longWords = realm.kind === "scripture" && results.length ? Math.floor(results.reduce((n, r) => n + (r.longWordsCorrect ?? 0), 0) / results.length) : 0;
  (world.cards.lastTrial ??= {})[seat] = { kind: realm.kind, tier: realm.tier, longWordsCorrect: longWords };
  world.cards.perfectUntilTick = perfect && grade.grade !== "backlash" ? world.tick + msToTicks(20000) : 0;
  if (grade.grade === "backlash") return undefined;
  if (mastery && cardStacks(world, "scribes-blessing", seat)) cardProc(world, seat, "scribes-blessing");
  const deep = mastery ? cardParam(world, "deep-incantation", "damageBonusPm", seat) : 0;
  const crit = (grade.grade === "heaven-sent" && cardStacks(world, "severing-truth", seat)) || (mastery && cardStacks(world, "heaven-splitting-prose", seat));
  return { actionId, talisman: realm.talisman, letters: 0, perfect, clean, stormUsed: false,
    lexicon: mastery && realm.kind === "scripture" && realm.tier === "heaven",
    bonusPm: (perfect ? cardParam(world, "flawless-edge", "damageBonusPm", seat) : 0) + deep
      + Math.min(cardValue(world, "scholars-echo", "damageMaxPm", seat), longWords * cardParam(world, "scholars-echo", "damagePerWordPm", seat))
      + (insight ? cardParam(world, "insight-resonance", "damageBonusPm", seat) : 0),
    critPm: crit ? cardValue(world, "severing-truth", "critMultiplierPm", seat) || cardValue(world, "heaven-splitting-prose", "critMultiplierPm", seat) : 1000,
    areaPm: 1000 + (mastery ? cardParam(world, "deep-incantation", "areaBonusPm", seat) : 0) };
}

function settle(world: World, realm: TalismanRealm, scored: TrialGrade): void {
  const state = world.talismans!;
  emit(world, { type: "realm-close", ...scored, ownerSeat: realm.ownerSeat, uid: realm.uid });
  if (scored.grade === "backlash") {
    onTrialGraded(world, realm, scored);
    startRealmCooldown(world, realm.quick);
    applyBacklash(world, realm.ownerSeat, realm.uid);
    state.slowUntilTick = world.tick + msToTicks(TALISMAN_RULES.aftermath.backlashSlowMs);
  } else {
    const card = onTrialGraded(world, realm, scored, world.casts.nextAction[realm.ownerSeat]!++);
    const slot = applyTalismanSlot(world, realm.ownerSeat, realm.talisman, realm.uid, scored.grade);
    if (card) {
      if (slot !== undefined) {
        const seat = realm.ownerSeat;
        const buffs = (world.cards!.slotBuffs ??= {})[seat] ??= {};
        const sever = scored.grade === "heaven-sent" && cardStacks(world, "severing-truth", seat);
        buffs[slot] = { untilTick: world.tick + msToTicks(20000), damagePm: card.bonusPm, critPm: card.critPm, sizePm: card.areaPm,
          critUntilTick: card.critPm > 1000 ? world.tick + msToTicks(sever ? 20000 : 10000) : world.tick };
      }
      onCardTrialApplied(world, realm.ownerSeat, card);
    }
    consumeTalisman(world, realm.ownerSeat, realm.uid);
    state.invulnUntilTick ??= world.seats.map(() => 0);
    for (const seat of world.seats) if (seat.human) state.invulnUntilTick[seat.seat] = world.tick + msToTicks(TALISMAN_RULES.aftermath.invulnerableMs);
    startRealmCooldown(world, realm.quick);
  }
}

/** Called in the command phase, before any other system of the closing tick. */
export function closeRealm(world: World): void {
  const state = world.talismans;
  const realm = state?.realm;
  if (!state || !realm || !isClosingTick(world, [])) return;
  delete state.realm;
  settle(world, realm, gradeTrial(realm.waitingSeats.map(seat => realm.results[seat]!), realm));
}

/** Weighted among nonempty groups; unavailable groups yield to the remaining weights. */
export function drawTrialWord(state: TalismansState, deck: readonly DeckWord[], candidates: readonly number[]): number | undefined {
  const pools = [
    candidates.filter(i => deck[i]!.group === "due" || deck[i]!.group === "weak"),
    candidates.filter(i => deck[i]!.group === "learning" && !deck[i]!.assumed),
    candidates.filter(i => deck[i]!.assumed || deck[i]!.group === "known"),
  ];
  // Assumed is a known word even when the source labels it due/weak.
  pools[0] = pools[0]!.filter(i => !deck[i]!.assumed);
  const weights = Object.values(TALISMAN_RULES.trial.words.sourceWeightsBps);
  const total = pools.reduce((n, p, i) => n + (p.length ? weights[i]! : 0), 0);
  if (!total) return candidates.length ? candidates[state.trialRng.int(0, candidates.length - 1)] : undefined;
  let roll = state.trialRng.int(0, total - 1);
  for (let i = 0; i < pools.length; i++) {
    const pool = pools[i]!;
    if (!pool.length) continue;
    roll -= weights[i]!;
    if (roll < 0) return pool[state.trialRng.int(0, pool.length - 1)];
  }
  return undefined;
}

type TrialDraw = Pick<TalismanRealm, "kind" | "tier" | "wordIdx" | "seedForView" | "sentenceWords" | "expectedMs" | "limitMs" | "trialLimitMs" | "allowedSlips" | "forceTypedQuestion">;

/** No lexical data enters the sim. Anagram feasibility here only checks movable letters. */
function movable(text: string): boolean {
  const inner = text.length >= TALISMAN_RULES.trial.truthAnchorFromLetters ? text.slice(1, -1) : text;
  return new Set(inner).size > 1;
}

/** T5 / §2.3, §4, §5.1: draw only from the common header snapshot. */
export function drawTrial(world: World, tier: TalismanTier, quick: boolean): TrialDraw | undefined {
  const state = world.talismans!;
  const deck = world.header.deck;
  const override = scenarios ? consumeDevTrial(world) : undefined;
  // Canonicalize duplicate ids so a duplicate header row cannot evade the repetition budget.
  const ids = new Set<string>();
  const encountered = deck.flatMap((w, i) => {
    if ((w.group === "new" && !w.assumed) || ids.has(w.wordId)) return [];
    ids.add(w.wordId); return [i];
  });
  const forceTypedQuestion = encountered.length === 0;
  const pool = forceTypedQuestion ? state.slot1Seen.slice() : encountered;
  if (!pool.length) {
    if (scenarios && override === "truth") emit(world, { type: "rejected", command: "dev-next-trial", reason: "truth-pool" });
    return undefined;
  }
  const kinds: readonly TrialKind[] = quick ? ["question", "truth"] : ["scripture", "mend", "question", "truth"];
  const possible = kinds.filter(k => k !== state.lastTrialKind && (k !== "truth" || pool.some(i => deck[i]!.text.length >= 4 && deck[i]!.text.length <= 8 && movable(deck[i]!.text))));
  const weight = (k: TrialKind): number => world.header.preset === "learn" && (k === "question" || k === "mend") ? TALISMAN_RULES.trial.learnKindMultiplier : 1;
  let roll = state.trialRng.int(0, Math.max(0, possible.reduce((n, k) => n + weight(k), 0) - 1));
  let kind: TrialKind = "question";
  for (const k of possible) { roll -= weight(k); if (roll < 0) { kind = k; break; } }
  if (forceTypedQuestion) kind = "question";
  // Keep the ordinary kind roll above; only replace its result, not the RNG call.
  if (override) {
    if (override === "truth" && !pool.some(i => deck[i]!.text.length >= 4 && deck[i]!.text.length <= 8 && movable(deck[i]!.text)))
      emit(world, { type: "rejected", command: "dev-next-trial", reason: "truth-pool" });
    else kind = override;
  }
  const bounds = TRIALS[kind].tiers[tier];
  const wanted = quick ? TALISMAN_RULES.quick.count : kind === "scripture" ? state.trialRng.int(1, 2) : state.trialRng.int(bounds.countMin, bounds.countMax);
  const wordIdx: number[] = [];
  const eligible = (i: number, wide: boolean): boolean => kind !== "truth" || (movable(deck[i]!.text) && deck[i]!.text.length >= (wide ? 4 : bounds.letterMin) && deck[i]!.text.length <= (wide ? 8 : Math.min(6, bounds.letterMax)));
  // Other groups first, wider truth lengths second, repetition debt third, fewer items last.
  for (const phase of [0, 1, 2]) {
    while (wordIdx.length < wanted) {
      const candidates = pool.filter(i => !wordIdx.includes(i) && eligible(i, phase > 0) && (phase === 2 || (state.trialWordUses[i] ?? 0) < TALISMAN_RULES.trial.words.maxRepeats));
      const index = drawTrialWord(state, deck, candidates);
      if (index === undefined) break;
      wordIdx.push(index);
    }
  }
  if (!wordIdx.length) { kind = "question"; wordIdx.push(drawTrialWord(state, deck, pool)!); }
  for (const index of wordIdx) state.trialWordUses[index] = (state.trialWordUses[index] ?? 0) + 1;
  let sentenceWords = 0;
  const e = state.trialE;
  const rule = TALISMAN_RULES.trial;
  const expectedFor = (chars: number): number => Math.floor(chars * 12000 / e) + rule.readMs;
  const limitFor = (expected: number): number => Math.floor(expected * rule.limitPm / 1000);
  if (kind === "scripture") {
    const [min, max] = rule.scriptureWords[tier];
    sentenceWords = state.trialRng.int(min, max);
    if (e < rule.slowBelowWpm) sentenceWords = Math.max(rule.minScriptureWords, Math.floor(sentenceWords * rule.slowScriptureCountPm / 1000));
    while (sentenceWords > rule.minScriptureWords && limitFor(expectedFor(sentenceWords * rule.charsPerScriptureWord)) > rule.maxMs) sentenceWords--;
  }
  const chars = kind === "scripture" ? sentenceWords * rule.charsPerScriptureWord : wordIdx.reduce((n, i) => n + deck[i]!.text.length + 1, 0);
  const thinkMs = kind === "scripture" ? 0 : rule.thinkMsPerItem * wordIdx.length;
  const expectedMs = expectedFor(chars) + thinkMs;
  const limitMs = Math.min(quick ? TALISMAN_RULES.quick.maxMs : rule.maxMs, limitFor(expectedMs));
  state.lastTrialKind = kind;
  return { kind, tier, wordIdx, sentenceWords, seedForView: state.trialRng.next(), expectedMs, limitMs, trialLimitMs: limitMs,
    allowedSlips: TRIALS[kind].tiers[tier].slips + (world.header.preset === "relax" ? rule.extraSlips : 0), forceTypedQuestion };
}

/** Internal talisman-open form, made only by the end-of-step queue. Never logged. */
function open(world: World, request: PendingRealmOpen & Extract<SimCommand, { type: "talisman-open" }>): void {
  const state = world.talismans!;
  const item = state.pouch[request.seat]?.find(p => p.uid === request.uid);
  if (!item) return;
  const def = TALISMANS[item.talisman];
  if (world.cardOffer || item.sealed || world.seats[request.seat]!.downUntil > world.tick || world.tick < (def.quick ? state.quickCooldownUntil : state.realmCooldownUntil)) {
    item.readyPending = false; syncTalismanWords(world); return;
  }
  const origin = { ...world.heroes![request.seat]! };
  const skill = SCHOOL_KIEM.find(d => d.id === def.skillId)!;
  const effect = skill.effect;
  let aim = request.aim;
  if (effect.kind === "zone" || effect.kind === "ultimate" || effect.kind === "crescent-barrage") {
    const range = effect.kind === "ultimate" ? SURVIVAL.pushes.ultimate.clusterRangeMm
      : effect.kind === "zone" ? Math.max(effect.rangeMm, SURVIVAL.pushes.slot4.clusterRangeMm) : SURVIVAL.pushes.slot4.clusterRangeMm;
    aim = groundPoint(world, aim, origin, mmToU(range), mmToU(effect.kind === "crescent-barrage" ? effect.aimRadiusMm : effect.radiusMm));
  }
  if (effect.kind === "line" && aim === null) {
    const target = skillTarget(world, request.seat, origin, mmToU(effect.lengthMm));
    if (target) aim = { x: target.x, z: target.z };
  }
  const trial = drawTrial(world, def.tier, def.quick);
  if (!trial) { item.readyPending = false; syncTalismanWords(world); return; }
  const realm: TalismanRealm = { ownerSeat: request.seat, uid: request.uid, talisman: def.id, openTick: world.tick, quick: def.quick,
    aim, origin, ...trial, results: {},
    waitingSeats: world.seats.filter(s => s.human && s.downUntil <= world.tick).map(s => s.seat) };
  if (realm.waitingSeats.length === 0) { settle(world, realm, { grade: "adept", accBps: 9000, speedBps: 7500 }); return; }
  state.realm = realm;
  emit(world, { type: "realm-open", ownerSeat: realm.ownerSeat, uid: realm.uid, talisman: def.id, quick: def.quick, seats: realm.waitingSeats, trialLimitMs: realm.trialLimitMs });
}

/** Word completion only queues; the realm becomes visible at the end of T. */
export function openPendingRealms(world: World): void {
  const state = world.talismans;
  if (!state || state.realm) return;
  state.pendingOpens.sort((a, b) => a.seat - b.seat);
  while (state.pendingOpens.length && !state.realm) open(world, { type: "talisman-open", ...state.pendingOpens.shift()! });
}
