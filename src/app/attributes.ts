/** Read model only. No commands, event drains, storage, RNG or writes to match objects.
 * Deadlines are absolute. Use the indicated clock in the view. */
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { skillCooldownMs, skillIn } from "../content/data/skill-registry";
import { SOULS, soulCost, soulSwordPm } from "../content/data/souls";
import { cardDefsFor } from "../content/data/talisman-cards";
import { TALISMANS } from "../content/data/talismans";
import { CARDS_RULES, CHAN_NGUYEN, PLAYER, SLOTS, STRENGTH, SURVIVAL, TALISMAN_RULES, matchMode } from "../content/rules";
import type { CardId, HitSource, LocalState, SlotId, World } from "../content/types";
import { accuracyPercent } from "../kit/input/text";
import { stepLocal } from "../local";
import { createLocal, WALK_U } from "../local/player";
import { barrierReductionPm } from "../local/zones";
import { bellOf, bellStands } from "../sim/bell-wall";
import { cardParam, cardStacks, cardValue } from "../sim/card-effects";
import { talismanSlotCard } from "../sim/card-word";
import { bucketPm, pRefOf, tamNhanOn, wHpOf, wordDamage } from "../sim/combat";
import { slotBusyUntil } from "../sim/energy";
import { autoRange } from "../sim/feel";
import { msToTicks } from "../sim/fixed";
import { kForSeat } from "../sim/pace";
import { heroArea } from "../sim/skill-area";
import { sellRefund } from "../sim/shop";
import { stillMindReduction } from "../sim/still-mind";
import { realmInvulnerable, survivalDamageTaken, survivalMeleeGap } from "../sim/survival-strike";
import { slotUpgradeFactors } from "../sim/talismans";
import { bellGuards, wardAt } from "../sim/wards";
import { slotWordRules } from "../typing/skill-lanes";
import { cultivationStatus } from "./cultivation-progress";
import { mastery } from "./mastery";
import type { SaveV2 } from "./progress";
import type { PaceMeter } from "./typing-pace";

const slots = [1, 2, 3, 4, 5] as const;
export interface Contribution {
  readonly source: string;
  readonly value: number;
}
export interface Attribute {
  readonly name: string;
  readonly unit: string;
  readonly total: number;
  readonly parts: readonly Contribution[];
}
type Rows = Record<string, Attribute>;
type Meter = Pick<PaceMeter, "wpm" | "words" | "cleanWords" | "sloppyWords">;

function row(name: string, unit: string, total: number, source: string): Attribute {
  return { name, unit, total, parts: [{ source, value: total }] };
}

/** Differences between successive authoritative totals retain rounding and caps. */
class Steps {
  private total = 0;
  private parts: Contribution[] = [];
  add(source: string, total: number) {
    if (!this.parts.length || total !== this.total) this.parts.push({ source, value: total - this.total });
    this.total = total;
    return this;
  }
  row(name: string, unit: string): Attribute {
    return { name, unit, total: this.total, parts: this.parts };
  }
}

// The speed modifiers are private to stepLocal. Measure a free step at spawn on
// disposable state, with no event reads, targeting, or access to live hero positions.
function walkSpeed(w: World, i: number): Attribute {
  const steps = new Steps().add("base", WALK_U);
  function sample(includeSlow: boolean) {
    const test = createLocal(i, w.stage, w.gPm, matchMode(w.header));
    test.seenTick = w.tick;
    test.autoNext = w.tick + 1;
    const x = test.x;
    stepLocal(test, { ...w, heroes: w.heroes?.map(hero => ({ ...hero })),
      talismans: includeSlow ? w.talismans : undefined }, [{ type: "arrows", mask: 8 }], true);
    return test.x - x;
  }
  if (cardStacks(w, "flowing-qi", i)) steps.add("flowing-qi", sample(false));
  if (w.tick < (w.talismans?.slowUntilTick ?? 0)) steps.add("backlash", sample(true));
  return steps.row("Walk Speed", "mm/s");
}

function body(w: World, l: LocalState, rows: Rows) {
  const i = l.seat, mode = matchMode(w.header), survival = l.survival;
  const base = survival ? SURVIVAL.hero.hpBase : PLAYER.hp;
  const scaled = createLocal(i, w.stage, w.gPm, mode).hpMax;
  rows.hpMax = new Steps().add("base", base).add("stage", scaled)
    .add(cardStacks(w, "glass-meridian", i) ? "glass-meridian" : "local", l.hpMax).row("Max Health", "HP");
  rows.hp = row("Health", "HP", l.hp, "local");
  rows.down = row("Down", "flag", +l.down, "local");
  rows.downUntil = row("Revive At", "tick", l.downUntil, "local");
  const shield = new Steps();
  let fromCards = 0;
  for (const part of survival?.cards?.shieldParts ?? []) shield.add(part.kind, fromCards += part.hp);
  rows.shield = shield.add("shop", l.shield).row("Shield", "HP");
  rows.shieldUntil = row("Item Shield End", "tick", l.shieldUntil, "shop");
  rows.healLeft = row("Healing Left", "HP", l.healLeft, "shop");
  rows.healUntil = row("Healing End", "tick", l.healUntil, "shop");
  rows.radius = row("Body Radius", "mm", PLAYER.radiusMm, "base");
  rows.dashUntil = row("Push Immunity End", "tick", l.dashUntil, "luu-quang-bo");
  rows.speed = walkSpeed(w, i);
  rows.healTotal = row("Healing Dose", "HP", l.healTotal, "shop");
  rows.healFrom = row("Healing Start", "tick", l.healFrom, "shop");
  rows.invulnerable = row("Invulnerable", "flag", +realmInvulnerable(w, i), "match");
  const ward = wardAt(w, i), bell = bellOf(w, i);
  rows.blocks = row("Ward Blocks", "blocks", ward?.charges ?? 0, "hoi-kiem-ho-than");
  if (ward) {
    const active = w.wards.list.find(entry => entry.id === ward.wardId)!;
    rows.wardUntil = row("Ward End", "tick", active.untilTick, "hoi-kiem-ho-than");
  }
  rows.wardRadius = row("Ward Radius", "u", ward?.radius ?? 0, "hoi-kiem-ho-than");
  rows.bell = row("Bell Guard", "flag", +bellGuards(w, i), "chuong-ho-the");
  rows.armour = row("Bell Armor", "HP", bell?.wall?.armour ?? 0, "chuong-ho-the");
  rows.armourMax = row("Max Bell Armor", "HP", bell?.wall?.full ?? 0, "chuong-ho-the");
  if (!survival) {
    rows.barrier = row("Barrier Reduction", "‰", barrierReductionPm(l), "barrier");
    rows.breakHeal = row("Rest Healing", "‰ HP", PLAYER.breakRegenPct * 10, "base");
    return;
  }
  rows.breakHeal = new Steps().add("base", SURVIVAL.hero.breakHealPm)
    .add("rest-pavilion", survival.breakHealPm).row("Rest Healing", "‰ HP");
  rows.cleanHeal = new Steps().add("base", SURVIVAL.hero.cleanWordHealPm)
    .add("jade-dew", survival.healPerCleanWordPm).row("Good+ Word Healing", "‰ HP");
  rows.cleanHealed = row("Clean Healing", "HP", survival.cleanWordHealedHp, "jade-dew");
  rows.cleanUsed = row("Clean Healing Used", "‰ HP", survival.cleanWordHealPm, "jade-dew");
  rows.healCap = new Steps().add("base", CARDS_RULES.healCapPerWaveHpPm)
    .add("blood-ink", cardValue(w, "blood-ink", "healCapPerWaveHpPm", i) || CARDS_RULES.healCapPerWaveHpPm)
    .row("Wave Healing Cap", "‰ HP");
  rows.healUsed = row("Wave Healing Used", "HP × 10000", survival.cards?.healX10000 ?? 0, "cards");
  rows.shieldCap = row("Wave Shield Cap", "‰ HP", CARDS_RULES.shieldCapPerWaveHpPm, "base");
  rows.shieldUsed = row("Wave Shield Used", "HP", survival.cards?.shieldGranted ?? 0, "cards");
  if (cardStacks(w, "golden-body-seal", i))
    rows.sealUsed = row("Golden Seal Used", "flag", +!!survival.cards?.goldenUsed, "golden-body-seal");
  rows.meleeGap = new Steps().add("base", msToTicks(SURVIVAL.hero.meleeGapMs))
    .add("iron-skin", survivalMeleeGap(w, i)).row("Melee Gap", "ticks");
  rows.ironSkin = row("Damage reduction", "‰", cardParam(w, "iron-skin", "damageReductionPm", i), "iron-skin");
  // Exact probe before shields, with no ward block. Never sum reductions as percentages.
  const plain = { ...w, cards: undefined };
  const taken = new Steps().add("base", 1000)
    .add("arena", survivalDamageTaken({ ...plain, talismans: undefined, stillMind: undefined,
      films: undefined, phase: "wave", header: { ...w.header, activity: undefined } }, i, 1000))
    .add("activity", survivalDamageTaken({ ...plain, talismans: undefined, films: undefined, phase: "wave" }, i, 1000))
    .add("still-mind", survivalDamageTaken({ ...plain, phase: "wave", films: undefined,
      talismans: w.talismans && { ...w.talismans, invulnUntilTick: undefined } }, i, 1000))
    .add("invulnerability", survivalDamageTaken(plain, i, 1000))
    .add("iron-skin", survivalDamageTaken(w, i, 1000));
  rows.taken = taken.row("Damage Taken", "HP / 1000");
  if (w.talismans) {
    rows.stillLayers = row("Still Mind", "layers", w.stillMind?.[i]?.layers ?? 0, "still-mind");
    rows.stillReduction = row("Still Mind Reduction", "‰", stillMindReduction(w, i, w.tick), "still-mind");
  }
}

// Card ownership is replay ordered. Attribute only the marginal amount still allowed by both caps.
function attackBonus(w: World, i: number, source: HitSource) {
  const owned: CardId[] = [];
  const probe = { ...w, cards: w.cards && { ...w.cards, owned } };
  const seats = w.skills.seats.slice();
  seats[i] = { ...seats[i]!, tichKiemPm: 0 };
  const steps = new Steps().add("formation", bucketPm({ ...probe, skills: { ...w.skills, seats } }, i, source))
    .add("tich-kiem", bucketPm(probe, i, source));
  for (const id of w.cards?.owned ?? []) {
    owned.push(id);
    steps.add(id, bucketPm(probe, i, source));
  }
  return steps.row("Skill bonus", "‰");
}

function upgrades(w: World, i: number, slot: SlotId, rows: Rows) {
  const t = w.talismans!, state = t.slotState[i]![slot]!;
  rows.level = row("Level", "levels", state.level, "talisman");
  if (slot === 2 || slot === 3 || slot === 4)
    rows.modeCooldown = row("Slot Cooldown Scale", "‰", TALISMAN_RULES.slotCooldownPm[slot], "talisman");
  const levels = t.slotState.slice();
  levels[i] = levels[i]!.slice();
  const probe = { ...w, talismans: { ...t, slotState: levels } };
  const damage = new Steps(), size = new Steps(), cooldown = new Steps();
  for (let n = 0; n <= state.grades.length; n++) {
    levels[i]![slot] = { ...state, level: n, grades: state.grades.slice(0, n) };
    const factors = slotUpgradeFactors(n === state.grades.length ? w : probe, i, slot);
    const source = state.grades[n - 1] ?? "base";
    damage.add(source, factors.damagePm);
    size.add(source, factors.sizePm);
    cooldown.add(source, factors.cooldownPm);
  }
  rows.damage = damage.row("Upgrade Damage", "‰");
  rows.size = size.row("Upgrade Size", "‰");
  rows.cooldown = cooldown.row("Upgrade Cooldown", "‰");
  const buff = w.cards?.slotBuffs?.[i]?.[slot];
  if (buff && w.tick < buff.untilTick) {
    rows.trialEnd = row("Trial Bonus End", "tick", buff.untilTick, "trial");
    rows.trialDamage = row("Trial Bonus", "‰", buff.damagePm, "trial");
    rows.trialSize = row("Trial Size", "‰", buff.sizePm, "trial");
  }
  if (buff && w.tick < buff.critUntilTick) {
    rows.crit = row("Critical Damage", "‰", buff.critPm, "trial");
    rows.critEnd = row("Critical End", "tick", buff.critUntilTick, "trial");
  }
}

function slotView(w: World, i: number, slot: SlotId) {
  const entry = skillIn(w.seats[i]!.loadout, slot);
  const open = w.talismans?.slotState[i]?.[slot]?.unlocked ?? true;
  const rows: Rows = {
    prepared: row("Prepared", "flag", +(w.casts.prepared[i]?.slot === slot), entry.id),
    open: row("Unlocked", "flag", +open, w.talismans ? "talisman" : "base"),
    bonus: attackBonus(w, i, entry.source),
    readyAt: row("Cooldown End", "tick", w.skills.seats[i]!.cooldownUntil[slot]!, entry.id),
    busyUntil: row("Cast End", "tick", slotBusyUntil(w, i, slot), entry.id),
  };
  if (w.talismans && slot >= 2 && slot <= 4) {
    // Same inputs as an ordinary Good cast, before target-specific bonuses.
    const cast = { seat: i, slot, quality: "good", channel: "typing",
      origin: { x: 0, z: 0 }, aim: null, actionId: -1, wordId: "", tick: w.tick,
      state: "resolved", heldUntil: 0, target: null, node: null } as const;
    const bonus = (world: World) => bucketPm(world, i, entry.source, talismanSlotCard(world, cast));
    const base = rows.bonus!;
    const parts = base.parts.slice();
    let total = base.total;
    function apply(source: string, value: number) {
      if (value !== total) parts.push({ source, value: value - total });
      total = value;
    }
    if (w.cards) {
      const counters = { ...w.cards.counters, streak: 0, shield: 0 };
      const probe = { ...w, cards: { ...w.cards, counters } };
      apply("trial", bonus(probe));
      counters.streak = w.cards.counters.streak ?? 0;
      apply("flowing-qi", bonus(probe));
    }
    apply("eternal-flow", bonus(w));
    rows.goodBonus = { name: "Good cast bonus", unit: "‰", total, parts };
  }
  if (w.souls) {
    if (entry.role !== "basic") {
      rows.cost = row("Soul cost", "souls", soulCost(entry), entry.id);
      rows.shared = row("Base shared cooldown", "ticks", SOULS.cooldownTicks, "souls");
      if (entry.role === "guard") rows.guard = row("Guard cooldown", "ticks", SOULS.guardCooldownTicks, entry.id);
    }
  } else {
    const loadout = w.seats[i]!.loadout;
    const lane = loadout.skills ? slotWordRules(loadout)[slot] : SLOTS[slot];
    rows.minLetters = row("Base Min Letters", "letters", lane.minLen, entry.id);
    rows.maxLetters = row("Base Max Letters", "letters", lane.maxLen, entry.id);
    rows.baseCooldown = new Steps().add(entry.id, skillCooldownMs(entry, false))
      .add("survival", skillCooldownMs(entry, !!w.survival)).row("Base cooldown", "ms");
    if (w.talismans) upgrades(w, i, slot, rows);
    else if (entry.role === "energy") rows.cost = row("Energy cost", "energy", CHAN_NGUYEN.full, entry.id);
  }
  return { slot, id: entry.id, name: entry.shortName, role: entry.role, source: entry.source, open, rows };
}

function typing(w: World, i: number, meter?: Meter): Rows {
  const p = w.seats[i]!.profile, keys = w.words.sessions[i]!.stats;
  const rows: Rows = {
    profileWpm: row("Profile Speed", "WPM", p.e, "profile"),
    profileAccuracy: row("Profile Accuracy", "‰", p.a, "profile"),
    cv: row("Variation", "‰", p.cv, "profile"),
    flash: row("Flash Speed", "WPM × 1000", w.words.flashE[i]!, "profile"),
    pace: new Steps().add("profile", w.header.seats[i]!.kPm).add("pace-update", kForSeat(w, i)).row("Pace", "‰"),
    switches: row("Switches", "times", keys.switches, "session"),
    locks: row("Locks", "times", keys.locks, "session"),
    lost: row("Lost Words", "words", keys.lost, "session"),
    forgiven: row("Forgiven Keys", "keys", keys.forgiven, "session"),
    keys: row("Keys", "keys", keys.keys, "session"),
    errors: row("Wrong keys", "keys", keys.errors, "session"),
    strays: row("No matching word", "keys", keys.strays, "session"),
    words: row("Words", "words", keys.done, "session"),
  };
  const misses = keys.errors + keys.strays;
  if (keys.keys) rows.accuracy = row("Accuracy", "%", accuracyPercent(keys.keys - misses, misses), "session");
  if (meter) {
    rows.measured = row("Meter Words", "words", meter.words, "meter");
    if (meter.wpm > 0) rows.wpm = row("Speed", "WPM", meter.wpm, "meter");
    rows.clean = row("Error-free words", "words", meter.cleanWords, "meter");
    rows.sloppy = row("Sloppy Words", "words", meter.sloppyWords, "meter");
  }
  const soul = w.souls?.[i], c = soul?.chain;
  if (w.cards?.owned.length && i === 0) rows.cardStreak = row("Card Streak", "words", w.cards.counters.streak ?? 0, "cards");
  if (soul) rows.soulStreak = row("Soul Streak", "words", soul.streak, "souls");
  if (w.feel && i === 0) rows.swordStreak = row("Sword Streak", "words", w.feel.streak, "feel");
  if (c) {
    rows.chain = row("Word Chain", "points", c.count, "chain");
    rows.longest = row("Best Chain", "points", c.longest, "chain");
    rows.held = row("Held Tier", "points", c.held, "chain");
    rows.next = row("Next Tier", "points", c.next, "chain");
    rows.paid = row("Paid Through", "points", c.paidThrough, "chain");
    rows.lastError = row("Last Error", "flag", +c.lastError, "chain");
    rows.chainDamage = row("Chain Bonus", "‰", c.damagePm, "chain");
    rows.rhythm = row("Rhythm", "‰", c.ratioPm, "chain");
    rows.baseline = row("Baseline", "WPM × 1000", c.baselineMilliWpm, "chain");
    rows.steady = row("Steady", "flag", +c.steady, "chain");
    rows.chainShield = row("Chain Shield", "flag", +c.shield, "chain");
  }
  return rows;
}

// Conditional parameters stay with the card. A trigger, target, or word is
// required to turn these into HP, a cooldown change or a reward.
const modifiers: Record<string, [string, string, typeof cardParam]> = {
  rangeBonusU: ["Extra Range", "u", cardParam], lengthBonusU: ["Extra Length", "u", cardParam],
  widthU: ["Volley Width", "u", cardParam], widthBonusPm: ["Width Bonus", "‰", cardParam],
  blocksBonus: ["Extra Blocks", "blocks", cardParam], pushBonusU: ["Extra Push", "u", cardParam],
  radiusBonusU: ["Base Radius Bonus", "u", cardParam], areaBonusPm: ["Size Bonus", "‰", cardParam],
  damageBonusPm: ["Damage Bonus", "‰", cardParam], damagePerMechanismPm: ["Per Mechanism", "‰", cardParam],
  damagePerWordPm: ["Per Long Word", "‰", cardParam], echoDamagePm: ["Echo Damage", "‰", cardValue],
  critMultiplierPm: ["Critical Scale", "‰", cardValue], vulnerablePm: ["Vulnerability", "‰", cardValue],
  burnBonusPm: ["Burn Bonus", "‰", cardParam], lightningBonusPm: ["Lightning Bonus", "‰", cardParam],
  spreadU: ["Spread", "u", cardValue], w100: ["Base Power", "W × 100", cardValue],
  burnW100: ["Burn Power", "W × 100", cardValue], targets: ["Targets", "targets", cardValue],
  speedBonusPm: ["Speed Bonus", "‰", cardParam], beastSpeedBonusPm: ["Beast Speed Bonus", "‰", cardParam],
  wordCostHpPm: ["Word Cost", "‰ HP", cardValue], lifestealPm: ["Life Steal", "‰", cardValue],
  lifestealMultiplierPm: ["Life Steal Scale", "‰", cardValue], healCapPerSecondHpPm: ["Second Cap", "‰ HP", cardValue],
  healCapPerWaveHpPm: ["Wave Cap", "‰ HP", cardValue], healHpPm: ["Healing", "‰ HP", cardValue],
  shieldHpPm: ["Shield", "‰ HP", cardValue], overhealToShieldPm: ["Overheal Conversion", "‰", cardValue],
  forgivenKeysPerWave: ["Forgiveness", "keys", cardValue], realmCooldownMs: ["Insight Cooldown", "ms", cardValue],
  cooldownReductionMs: ["Cooldown Cut", "ms", cardParam], cooldownFloorMs: ["Cooldown Floor", "ms", cardValue],
  dropBonusPm: ["Kill Gold Bonus", "‰", cardParam], linhSaBonusPm: ["Kill Gold Bonus", "‰", cardParam],
  interestPm: ["Interest", "‰", cardParam], interestMax: ["Interest Cap", "gold", cardParam],
  shopDiscountPm: ["Shop Discount", "‰", cardParam], noMechanismLinhSa: ["Empty Field Gift", "gold", cardParam],
  holdMs: ["Hold", "ms", cardParam], kiemThungRadiusBonusU: ["Stake Radius Bonus", "u", cardParam],
  chanceBonusBps: ["Drop Bonus", "bps", cardParam], spiritWeightBonusBps: ["Spirit Weight Bonus", "bps", cardParam],
  pityHalf: ["Guarantee Gain", "half points", cardValue], counterWords: ["Counter Weight", "words", cardValue],
};

function inventory(w: World, i: number, rows: Rows) {
  const wallet = w.economy.wallets[i]!, items = w.consumables.seats[i]!;
  rows.linhSa = row("Gold", "gold", wallet.linhSa, "wallet");
  rows.thuHach = row("Beast Cores", "cores", wallet.thuHach, "wallet");
  rows.itemReady = row("Item Cooldown End", "tick", items.cooldownUntil, "shop");
  for (const item of items.slots) {
    if (!item.item) continue;
    const def = CONSUMABLE_DEFS[item.item];
    const parts = item.ranks?.map(rank => ({ source: rank, value: 1 }));
    const count = row(def.name, "items", item.count, "shop");
    rows["item." + item.item] = parts?.length === item.count ? { ...count, parts } : count;
  }
  for (const m of w.mechanisms.slots) {
    if (!m.mech) continue;
    const key = "mechanism." + m.index + "." + m.mech;
    rows[key + ".refund"] = row("Sell Value", "gold", sellRefund(w, m), m.mech);
    rows[key] = row(MECHANISM_DEFS[m.mech].name, "levels", m.level, m.rank ?? "shop");
  }
  const defs = cardDefsFor(w);
  for (const id of new Set(w.cards?.owned)) {
    const count = cardStacks(w, id, i);
    if (!count) continue;
    const def = defs[id]!, key = "card." + id;
    rows[key] = row(def.name, "stacks", count, id);
    for (const param of Object.keys(def.params)) {
      const spec = modifiers[param];
      if (!spec) continue;
      const [name, unit, read] = spec;
      rows[key + "." + param] = row(name, unit, read(w, id, param, i), id);
    }
  }
  if (i === 0 && w.cards?.owned.length) {
    const c = w.cards.counters;
    rows.forgiven = row("Card Forgiveness Used", "keys", c.forgiven ?? 0, "calm-mind");
    rows.perfect = row("Critical Counter", "words", c.perfect ?? 0, "severing-truth");
    rows.barrierCount = row("Shield Counter", "words", c.barrier ?? 0, "unbroken-barrier");
    rows.arc = row("Arc Counter", "words", c.arc ?? 0, "arcing-qi");
    rows.lexiconReady = row("Lexicon Ready", "tick", c.lexiconReady ?? 0, "grand-lexicon");
    if (w.talismans) {
      rows.insight = row("Insight Counter", "trials", c.insightStreak ?? 0, "insight-resonance");
      rows.afterglow = row("Afterglow End", "tick", c.afterglowUntil ?? 0, "afterglow-blades");
      rows.perfectEnd = row("Perfect Trial End", "tick", w.cards.perfectUntilTick ?? 0, "trial");
    }
  }
  const t = w.talismans;
  if (t) {
    rows.pouchSize = new Steps().add("base", TALISMAN_RULES.pouch.max)
      .add("talisman-pouch", t.pouchSize[i]!).row("Pouch Size", "slots");
    rows.pouchUsed = row("Talismans", "items", t.pouch[i]!.length, "pouch");
    rows.trialSpeed = row("Trial Speed", "WPM", t.trialE, "profile");
    rows.slowEnd = row("Backlash End", "tick", t.slowUntilTick ?? 0, "backlash");
    rows.safeEnd = row("Protection End", "tick", t.invulnUntilTick?.[i] ?? 0, "trial");
    rows.pity = row("Guarantee", "half points", t.pityHalf, "loot");
    rows.realmReady = row("Insight Ready", "tick", t.realmCooldownUntil, "trial");
    rows.quickReady = row("Quick Ready", "tick", t.quickCooldownUntil, "trial");
    for (const item of t.pouch[i]!) {
      const key = "pouch." + item.uid + "." + item.talisman;
      rows[key] = row(TALISMANS[item.talisman].name, "item", 1, item.talisman);
      rows[key + ".sealEnd"] = row("Seal End", "tick", item.sealedUntil, "backlash");
      rows[key + ".pending"] = row("Trigger Pending", "flag", +item.readyPending, "pouch");
      rows[key + ".sealed"] = row("Sealed", "flag", +item.sealed, "pouch");
      rows[key + ".backlashes"] = row("Backlashes", "times", item.backlashes, "pouch");
    }
  }
}

function progression(save: SaveV2, rows: Rows) {
  const status = cultivationStatus(save);
  rows.realm = row(status.rank.name, "realm", status.realm, "save");
  rows.tuVi = row("Cultivation", "points", status.tuVi, "save");
  rows.progress = row(status.rank.period, "points", status.current, "save");
  rows.cost = row("Rank Cost", "points", status.rank.cost, "rank");
  rows.trial = row("Trial Ready", "flag", +status.ready, "save");
  rows.complete = row("Complete", "flag", +status.complete, "save");
  rows.fraction = row("Cultivation Remainder", "tenths", status.book.tenth, "save");
  rows.ink = row("Ink Qi", "points", save.vanKhi, "save");
  rows.marks = row("Daily Marks", "marks", save.goals?.marks ?? 0, "goals");
  rows.weeks = row("Weekly Marks", "weeks", save.goals?.weeks ?? 0, "goals");
  rows.souvenirs = row("Souvenirs", "items", save.goals?.souvenirs ?? 0, "goals");
  for (const [stage, stars] of Object.entries(save.stars)) rows["stars." + stage] = row("Best Stars", "stars", stars, stage);
  rows.cores = row("Saved Cores", "cores", save.thuHach, "save");
  for (const kind of ["skills", "paths"] as const) {
    for (const id of Object.keys(status.book[kind])) {
      const m = mastery(status.book, kind, id);
      rows[kind + "." + id] = row(m.mark ?? "Practice", "uses", m.count, id);
      if (m.next !== undefined) rows[kind + "." + id + ".next"] = row("Next Mark", "uses", m.next, id);
    }
  }
}

function snapshot(w: World, l: LocalState, meter?: Meter, save?: SaveV2) {
  const i = l.seat, seat = w.seats[i]!, skills = w.skills.seats[i]!, soul = w.souls?.[i];
  const stats: Rows = {}, saved: Rows = {};
  body(w, l, stats);
  inventory(w, i, stats);
  if (save) progression(save, saved);
  stats.realm = row("Stage Realm", "realm", w.realm, "stage");
  stats.power = new Steps().add("base", STRENGTH.gPmByRealm[0]).add("stage", w.gPm).row("Power Scale", "‰");
  stats.reference = new Steps().add("base", STRENGTH.pRefHp).add("stage", pRefOf(w)).row("Word Power", "HP");
  stats.area = new Steps().add("base", 1000).add("survival", heroArea(w, 1000)).row("Area Scale", "‰");
  stats.autoNext = row("Next Auto Check", "tick", l.autoNext, "local");
  stats.bands = row("Queued Volleys", "bands", skills.bands, "ngu-kiem-quyet");
  if (seat.loadout.tamPhap === "kiem-tam" && !soul)
    stats.heartReady = row("Sword Heart Ready", "tick", skills.kiemTamReadyAt, "kiem-tam");
  const auto = skillIn(seat.loadout, "auto").def.effect;
  if (auto.kind === "auto") {
    stats.autoRange = new Steps().add("phi-kiem", auto.rangeMm).add("reach", autoRange(w, auto.rangeMm)).row("Auto Range", "mm");
    stats.autoInterval = row("Auto Interval", "ms", auto.everyMs, "phi-kiem");
    stats.autoReady = row("Auto Ready", "tick", skills.autoReadyAt, "phi-kiem");
    stats.autoBase = new Steps().add("phi-kiem", wHpOf({ ...w, gPm: STRENGTH.gPmByRealm[0] }, auto.w100))
      .add("stage", wHpOf(w, auto.w100)).row("Base Auto Hit", "HP");
    stats.primed = row("Double Strike", "flag", +!!w.feel?.primed, "feel");
  }
  // Neutral, Good word before the volley splits or the soul sword multiplier.
  const base = { ...w, souls: undefined };
  const seats = w.skills.seats.slice();
  seats[i] = { ...skills, tichKiemPm: 0 };
  stats.word = new Steps().add("base", STRENGTH.pRefHp).add("stage", pRefOf(w))
    .add("formation", wordDamage({ ...base, skills: { ...w.skills, seats } }, i, "good"))
    .add("tich-kiem", wordDamage(base, i, "good")).add("chain", wordDamage(w, i, "good")).row("Good Word", "HP");
  if (soul) {
    stats.souls = row("Souls", "souls", soul.balance, "souls");
    stats.limit = row("Soul Limit", "souls", SOULS.limit, "base");
    stats.minLetters = row("Stream Min Letters", "letters", SOULS.stream.minLen, "souls");
    stats.maxLetters = row("Stream Max Letters", "letters", SOULS.stream.maxLen, "souls");
    stats.bubbles = row("Word Capacity", "words", soul.cap, "profile");
    stats.liveWords = row("Active Words", "words", soul.bubbles.length, "souls");
    stats.goldenAt = row("Golden Word Ready", "soul tick", soul.nextGoldenAt, "souls");
    stats.soulReady = row("Soul Ready", "tick", soul.readyAt, "souls");
    stats.sword = new Steps().add("base", SOULS.swordDamagePm)
      .add("profile", soulSwordPm(w.header.seats[i]!.profile.e)).row("Soul Sword", "‰");
  } else if (!w.talismans) {
    stats.energy = row("Energy", "energy × 1000", seat.chanNguyenPm, "match");
    stats.energyMax = row("Energy Limit", "energy", CHAN_NGUYEN.full, "base");
  }
  const path = w.cultivation?.[i];
  if (path) {
    stats.patterns = row("Patterns", "times", path.successes, w.header.path!);
    stats.paid = row("Rewarded This Wave", "times", path.paid, w.header.path!);
  }
  return { stats, saved, typing: typing(w, i, meter), slots: slots.map(slot => slotView(w, i, slot)) };
}

type Immutable<T> = T extends object ? { readonly [K in keyof T]: Immutable<T[K]> } : T;
export type Attributes = Immutable<ReturnType<typeof snapshot>>;

/** A reusable sequence of primitives, not a hash. Detect in-place changes even
 * within a single tick, and don't rebuild on clock motion alone. SaveV2 is immutable. */
class Cache {
  result?: Attributes;
  private values: unknown[] = [];
  private cursor = 0;
  private dirty = false;
  private see(value: unknown) {
    if (this.values[this.cursor] !== value) {
      this.values[this.cursor] = value;
      this.dirty = true;
    }
    this.cursor++;
  }
  private list(values?: readonly unknown[]) {
    this.see(values?.length);
    if (values) for (let j = 0; j < values.length; j++) this.see(values[j]);
  }
  changed(w: World, l: LocalState, meter?: Meter, save?: SaveV2) {
    this.cursor = 0;
    this.dirty = false;
    const i = l.seat, seat = w.seats[i]!, skill = w.skills.seats[i]!, t = w.talismans;
    this.see(save); this.see(save?.revision); this.see(i); this.see(w.realm); this.see(w.gPm);
    this.see(seat.loadout.tamPhap); this.see(seat.loadout.guard); this.see(skillIn(seat.loadout, 4));
    this.list(seat.loadout.skills); this.see(seat.chanNguyenPm); this.see(seat.kPm);
    this.see(seat.profile.e); this.see(seat.profile.a); this.see(seat.profile.cv); this.see(w.words.flashE[i]);
    this.see(skill.bands); this.see(skill.kiemTamReadyAt); this.see(skill.tichKiemPm); this.see(skill.autoReadyAt);
    this.see(w.casts.prepared[i]?.slot);
    this.list(skill.cooldownUntil); this.see(tamNhanOn(w));
    const auto = skillIn(seat.loadout, "auto").def.effect;
    this.see(auto.kind === "auto" && autoRange(w, auto.rangeMm)); this.see(w.feel?.primed); this.see(w.feel?.streak);
    this.see(l.autoNext); this.see(l.hp); this.see(l.hpMax); this.see(l.down); this.see(l.downUntil); this.see(l.dashUntil);
    this.see(l.shield); this.see(l.shieldUntil); this.see(l.healLeft); this.see(l.healUntil);
    this.see(l.healTotal); this.see(l.healFrom);
    this.see(l.survival?.cleanWordHealedHp); this.see(l.survival?.cleanWordHealPm);
    this.see(l.survival?.cards?.healX10000); this.see(l.survival?.cards?.shieldGranted); this.see(l.survival?.cards?.goldenUsed);
    this.see(l.survival?.breakHealPm); this.see(l.survival?.healPerCleanWordPm);
    if (!l.survival) this.see(barrierReductionPm(l));
    const parts = l.survival?.cards?.shieldParts;
    this.see(parts?.length);
    if (parts) for (let j = 0; j < parts.length; j++) {
      const part = parts[j]!;
      this.see(part.kind); this.see(part.hp);
    }
    this.see(w.wards.list.length);
    for (let j = 0; j < w.wards.list.length; j++) {
      const ward = w.wards.list[j]!;
      this.see(ward.seat); this.see(ward.charges); this.see(ward.radiusU);
      this.see(ward.untilTick); this.see(w.tick < ward.untilTick);
    }
    this.see(realmInvulnerable(w, i));
    const forge = w.skills.forge;
    if (forge) for (let j = 0; j < forge.length; j++) {
      const cast = forge[j]!;
      if (cast.seat !== i || !cast.bellGuard) continue;
      this.see(cast.castTick); this.see(cast.wall?.armour); this.see(cast.wall?.full);
      this.see(cast.wall?.skip); this.see(bellStands(cast, w.tick));
      break;
    }
    const keys = w.words.sessions[i]!.stats;
    this.see(keys.keys); this.see(keys.errors); this.see(keys.strays); this.see(keys.done);
    this.see(keys.switches); this.see(keys.locks); this.see(keys.lost); this.see(keys.forgiven);
    this.see(meter?.words); this.see(meter?.wpm); this.see(meter?.cleanWords); this.see(meter?.sloppyWords);
    this.see(w.cultivation?.[i]?.successes); this.see(w.cultivation?.[i]?.paid);
    const soul = w.souls?.[i], c = soul?.chain;
    this.see(soul?.balance); this.see(soul?.readyAt); this.see(soul?.cap); this.see(soul?.streak);
    this.see(soul?.bubbles.length); this.see(soul?.nextGoldenAt); this.see(c?.paidThrough); this.see(c?.lastError);
    this.see(c?.count); this.see(c?.longest); this.see(c?.held); this.see(c?.next); this.see(c?.damagePm);
    this.see(c?.ratioPm); this.see(c?.baselineMilliWpm); this.see(c?.steady); this.see(c?.shield);
    const counters = w.cards?.counters;
    this.list(w.cards?.owned); this.see(counters?.streak); this.see(counters?.shield);
    this.see(counters?.forgiven); this.see(counters?.perfect); this.see(counters?.barrier);
    this.see(counters?.arc); this.see(counters?.lexiconReady); this.see(counters?.insightStreak);
    this.see(counters?.afterglowUntil); this.see(w.cards?.perfectUntilTick);
    const wallet = w.economy.wallets[i]!, items = w.consumables.seats[i]!;
    this.see(wallet.linhSa); this.see(wallet.thuHach); this.see(items.cooldownUntil);
    for (let j = 0; j < items.slots.length; j++) {
      const s = items.slots[j]!;
      this.see(s.item); this.see(s.count); this.list(s.ranks);
    }
    for (let j = 0; j < w.mechanisms.slots.length; j++) {
      const m = w.mechanisms.slots[j]!;
      this.see(m.mech); this.see(m.level); this.see(m.rank); this.see(sellRefund(w, m));
    }
    if (t) {
      this.see(t.trialE); this.see(t.invulnUntilTick?.[i]); this.see(t.slowUntilTick);
      this.see(t.pityHalf); this.see(t.pouchSize[i]); this.see(t.realmCooldownUntil); this.see(t.quickCooldownUntil);
      this.see(w.tick < (t.slowUntilTick ?? 0)); this.see(w.stillMind?.[i]?.layers ?? 0); this.see(stillMindReduction(w, i, w.tick));
      const pouch = t.pouch[i]!;
      this.see(pouch.length);
      for (let j = 0; j < pouch.length; j++) {
        const p = pouch[j]!;
        this.see(p.uid); this.see(p.talisman); this.see(p.sealedUntil); this.see(p.readyPending); this.see(p.sealed); this.see(p.backlashes);
      }
      for (let slot = 1; slot <= 5; slot++) {
        const s = t.slotState[i]![slot]!, b = w.cards?.slotBuffs?.[i]?.[slot as SlotId];
        this.see(s.unlocked); this.see(s.level); this.list(s.grades);
        this.see(b && w.tick < b.untilTick && b.untilTick); this.see(b && w.tick < b.critUntilTick && b.critUntilTick);
        this.see(b?.damagePm); this.see(b?.sizePm); this.see(b?.critPm);
      }
    }
    if (this.cursor !== this.values.length) {
      this.values.length = this.cursor;
      this.dirty = true;
    }
    return this.dirty;
  }
}

const cache = new WeakMap<World, Map<number, Cache>>();

/** Pass the meter fed with this player's word events. Omit it or the save if unavailable. */
export function readAttributes(w: World, l: LocalState, meter?: Meter, save?: SaveV2): Attributes {
  let seats = cache.get(w);
  if (!seats) cache.set(w, seats = new Map());
  let current = seats.get(l.seat);
  if (!current) seats.set(l.seat, current = new Cache());
  if (current.changed(w, l, meter, save) || !current.result) current.result = snapshot(w, l, meter, save);
  return current.result;
}

export interface AttributeChange {
  readonly key: string;
  readonly before?: Attribute;
  readonly after?: Attribute;
  readonly delta: number;
}

/** Compare two already settled snapshots. Absence differs from a zero total.
 * A source replacement (including a shop rank) is visible even at zero delta. */
export function compareAttributes(before: Attributes, after: Attributes): AttributeChange[] {
  const changes: AttributeChange[] = [];
  function compare(prefix: string, a: Readonly<Rows>, b: Readonly<Rows>) {
    for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[id], y = b[id];
      if (x === y || (x && y && x.total === y.total && x.name === y.name && x.unit === y.unit &&
        x.parts.length === y.parts.length && x.parts.every((part, n) =>
          part.source === y.parts[n]!.source && part.value === y.parts[n]!.value))) continue;
      changes.push({ key: prefix + "." + id, before: x, after: y, delta: (y?.total ?? 0) - (x?.total ?? 0) });
    }
  }
  for (const group of ["stats", "typing", "saved"] as const) compare(group, before[group], after[group]);
  for (const slot of after.slots) compare("slot." + slot.slot, before.slots[slot.slot - 1]!.rows, slot.rows);
  return changes;
}
