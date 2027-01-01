import { GOLDEN_SENTENCES } from "./data/golden-sentences";
import { SOULS, WORD_CHAIN, isSoulAuto } from "./data/souls";
import { PRACTICE } from "../typing/practice";
import { EVENT_RULES, eventPlan, ordinarySurvival } from "./data/run-events";
import { OPEN_ARENA } from "./open-arena";
import { FAN_ARENA } from "./fan-arena";
import { BEASTS, GENERALS } from "./data/beasts";
import { BOSSES, OPEN_FRONT_BOSS } from "./data/boss";
import { CARDS } from "./data/cards";
import { TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS } from "./data/talisman-cards";
import { CONSUMABLE_DEFS } from "./data/consumables";
import { SHOP_V2 } from "./data/shop-ranks";
import { SHOP_ITEMS } from "./data/economy";
import { ELITE_TRAITS } from "./data/elites";
import { MECHANISM_DEFS } from "./data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "./data/school-kiem";
import { HABITS } from "./data/habits";
import { FOES } from "./data/foes";
import { LOTUS_RAIN } from "./data/frost-lance";
import { skillRulesPart } from "./data/skill-registry";
import { SUMMONED_TELEGRAPHS, TELEGRAPHS } from "./data/telegraphs";
import { GRADES, TALISMANS, TRIALS } from "./data/talismans";
import { TWIN_PEARL } from "./data/twin-pearl";
import { PATH_RULES, RULES, CARDS_RULES, SURVIVAL, TALISMAN_RULES, OPEN_ARENA_TUNING, contentHash } from "./rules";
import type { ReplayHeader, StageDef } from "./types";
import { BORROWED_V1, DAILY_TRIAL, TWIN_TIDE, validDay } from "./data/short-modes";
import { HIDDEN_PATHS, pathSkills, validPathActivity } from "./data/paths";
import { KING_HUNT } from "./data/hunt";
import { activityStage, MODES, STAGES, THANH_THACH_AI } from "./data/stage-m0a";
import { HIT_AREA } from "./hit-area";
import { EVEN_HITS } from "./even-hits";
import { LIVING, type LivingActivity, type LivingHeader } from "./data/living";

type RuleVariant = Pick<ReplayHeader, "shop" | "stock" | "souls" | "wordChain" | "mode" | "skillMode" | "arena" | "spawn" | "swordKey2" |
  "runEvents" | "hitArea" | "evenHits" | "iceRain" | "path" | "foes" | "foeOnly" | "habits" | "habitOnly" | "spacedPractice"> & {
  readonly loadout?: ReplayHeader["loadout"];
  readonly fourSkills?: true;
  readonly activity?: ReplayHeader["activity"] | LivingActivity;
};

/**
 * Hash of every rule and data table a replay depends on: rules.ts, the stage
 * (with its waves) and each data file. A replay whose hash differs was made
 * under other rules. A header with a trial variant (`swordKey2`, `mode`, `skillMode`, `loadout.skills`, `iceRain`, `evenHits`, `path`, `foes`, `activity`) adds that
 * variant's table, so its replays are covered too; without one the parts and
 * the hash are what they were.
 */
export function matchRulesHash(stage: StageDef, variant: RuleVariant = {}): string {
  const parts: unknown[] = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
  if (variant.shop === 2) parts.push(SHOP_V2);
  if (variant.shop === 2 && variant.stock === 2) parts.push({ stock: 2 });
  if (variant.swordKey2 === "twin-pearl") parts.push(TWIN_PEARL);
  if (variant.mode === "survival") parts.push(SURVIVAL, CARDS, CARDS_RULES);
  if (variant.mode === "survival" && variant.skillMode === "talisman") parts.push(TALISMANS, TRIALS, GRADES, TALISMAN_RULES, TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS);
  if (variant.arena === "fan") parts.push(FAN_ARENA);
  // The open field's front assault fights Xiangliu (OPEN_FRONT_BOSS), so its def and telegraphs hash with the field.
  if (variant.arena === "open") parts.push(OPEN_ARENA, OPEN_FRONT_BOSS, SUMMONED_TELEGRAPHS);
  if (variant.arena === "open" && variant.skillMode === "talisman") parts.push(OPEN_ARENA_TUNING);
  if (variant.souls === 1) parts.push({ souls: 1, rules: SOULS, sentences: GOLDEN_SENTENCES });
  if (variant.wordChain === 1) parts.push({ wordChain: 1, rules: WORD_CHAIN });
  if (variant.fourSkills === true) parts.push(skillRulesPart());
  if (variant.habits === 1) parts.push(HABITS, variant.habitOnly ?? "all");
  if (variant.foes === 2) parts.push(FOES, variant.foeOnly ?? "all");
  if (variant.evenHits === 1) parts.push({ evenHits: 1, split: EVEN_HITS });
  if (variant.hitArea === 1) parts.push({ hitArea: 1, radii: HIT_AREA });
  if (variant.iceRain === "lotus") parts.push(LOTUS_RAIN);
  // Hash the scheduling policy, never the player-specific deck indices.
  if (variant.spacedPractice) parts.push(PRACTICE);
  if (variant.spacedPractice && variant.souls) parts.push({ soulPractice: 1 });
  if (variant.path) parts.push({ path: variant.path, rules: PATH_RULES[variant.path] });
  if (variant.activity) {
    const a = variant.activity;
    if (("band" in a || "wpm" in a) && Object.hasOwn(LIVING, a.id)) {
      parts.push(a.id, a.v, a.id === "runaway-words" ? a.wpm : a.band, a.voice, LIVING[a.id]);
      return contentHash(parts);
    }
    const { text, ...rules } = a.id === "hidden-paths" ? HIDDEN_PATHS : a.id === "king-hunt" ? KING_HUNT : a.id === "daily-trial" ? DAILY_TRIAL : TWIN_TIDE;
    const kit = variant.loadout;
    parts.push(rules, variant.spawn, [kit?.guard, kit?.tamPhap, kit?.skills], a.id === "daily-trial" ? a.threshold : null);
  }
  if (variant.runEvents && !stage.battle && variant.mode === "survival" && !variant.activity && variant.skillMode !== "talisman") parts.push(EVENT_RULES);
  return contentHash(parts);
}

/** Validate against the registered stage, before applying arena overrides. Legacy hashes stay readable. */
export function checkActivity(h: ReplayHeader | LivingHeader): void {
  if ("kind" in h) {
    const a = h.activity;
    if (h.kind !== "living" || !a || !Object.hasOwn(LIVING, a.id) || a.v !== 1 || Object.keys(a).length !== 4 ||
        (a.id === "runaway-words" ? !Number.isInteger(a.wpm) || a.wpm < 10 || a.wpm > 150 : ![25,35,70].includes(a.band)) ||
        typeof a.voice !== "boolean" || (a.id !== "echo-forge" && a.voice) || h.seed !== (h.seed >>> 0) ||
        h.stageId !== THANH_THACH_AI.id || h.rulesHash !== matchRulesHash(THANH_THACH_AI, { activity: a })) {
      throw new Error("living: incompatible replay");
    }
    return;
  }
  if (h.wordChain !== undefined && (h.wordChain !== 1 || h.souls !== 1)) throw new Error("match: incompatible word chain");
  if (h.souls !== undefined) {
    const stage = STAGES[h.stageId];
    if (h.souls !== 1 || !stage || stage.battle || h.mode !== "survival" || h.path || h.activity || h.foes || h.foeOnly ||
        h.carry !== undefined || (h.spacedPractice !== undefined && (!Array.isArray(h.spacedPractice) ||
          h.spacedPractice.some(i => !Number.isSafeInteger(i) || !h.deck[i] || h.deck[i]!.group === "new"))) ||
        h.skillMode === "talisman" || !h.loadout.skills || h.seats.some(s => !Number.isSafeInteger(s.profile.e)) ||
        (h.loadout.auto !== undefined && !isSoulAuto(h.loadout.auto)) ||
        h.rulesHash !== matchRulesHash(stage, { ...h, fourSkills: true })) throw new Error("match: incompatible souls");
  } else if (h.loadout.auto !== undefined) throw new Error("match: auto requires souls");
  if (h.runEvents) {
    const stage = STAGES[h.stageId];
    if (!stage || stage.battle || !ordinarySurvival(h) || contentHash([h.runEvents]) !== contentHash([eventPlan(h.seed, h.runEvents.previous)])
      || h.rulesHash !== matchRulesHash(stage, { ...h, fourSkills: h.loadout.skills ? true : undefined })) {
      throw new Error("match: incompatible run events");
    }
  }
  if (h.habits !== undefined || h.habitOnly !== undefined) {
    const stage = STAGES[h.stageId];
    if (h.habits !== 1 || !stage || h.mode !== "survival" || h.arena !== "open" ||
        h.skillMode === "talisman" || h.path || h.activity || h.seats.length !== 1 ||
        (h.habitOnly !== undefined && !HABITS.order.includes(h.habitOnly)) ||
        h.rulesHash !== matchRulesHash(stage, { ...h, fourSkills: !!h.loadout.skills || undefined }))
      throw new Error("match: incompatible habits");
  }
  const a = h.activity;
  if (!a) {
    if (HIDDEN_PATHS.rooms.some(p => p.stageId === h.stageId) || MODES.some(m => ("goal" in m || "hunt" in m) && (m.stage.id === h.stageId ||
        ("oddStage" in m && m.oddStage.id === h.stageId) || ("secondStage" in m && m.secondStage.id === h.stageId)))) {
      throw new Error("match: missing activity");
    }
    return;
  }
  const invalid = () => { throw new Error("match: incompatible activity"); };
  if ((a.id !== "daily-trial" && a.id !== "twin-tide" && a.id !== "king-hunt" && a.id !== "hidden-paths") || a.v !== 1 || typeof a.runId !== "string" || !a.runId ||
      !Number.isSafeInteger(a.attempt) || a.attempt < 1 || h.seats.length !== 1 || h.mode !== "survival" ||
      h.arena !== "open" || h.spawn !== (a.id === "king-hunt" ? KING_HUNT.legs[a.leg]?.spawn : "front") || (h.skillMode ?? "slots") !== "slots" ||
      !h.loadout.skills || h.iceRain !== "lotus" || h.newWordAllowance !== 0 ||
      !h.deck.length || h.deck.some(w => w.group === "new")) invalid();
  if (a.id === "king-hunt" && ((a.leg !== 0 && a.leg !== 1) || a.runSeed !== (a.runSeed >>> 0) ||
      h.seed !== ((a.runSeed + KING_HUNT.legs[a.leg].seedOffset) >>> 0))) invalid();
  if (a.id === "daily-trial" && (a.day !== h.seed || !validDay(a.day) ||
      typeof a.practiceOnly !== "boolean" || !DAILY_TRIAL.thresholds.includes(a.threshold))) invalid();
  if (a.id === "hidden-paths" && (!validPathActivity(a, h.seed) || !pathSkills(h.loadout.skills))) invalid();
  if (a.id !== "twin-tide" && a.id !== "hidden-paths" && (
      h.loadout.guard !== "ward" || h.loadout.tamPhap !== "kiem-tam" ||
      !BORROWED_V1.every((id, i) => id === h.loadout.skills?.[i]))) invalid();
  const stage = activityStage(a);
  if (stage.id !== h.stageId || h.rulesHash !== matchRulesHash(stage, { ...h, fourSkills: true })) invalid();
}
